from __future__ import annotations

import os
import sys
import tempfile
import unittest
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from fastapi import HTTPException

from app.core.db import get_conn, init_db
from app.main import create_app
from app.schemas.models import CleanOptions, CommitImportRequest, TemplateCreateRequest
from app.services.cleaner import (
    clean_date,
    clean_domain,
    extract_corporate_domain,
    infer_currency_from_header,
    map_and_clean_row,
    parse_amount_and_currency,
    suggest_email_fix,
)
from app.services.crm_service import get_crm_stats
from app.services.import_service import build_error_csv, commit_import, preview_import, rollback_import_batch
from app.services.mapper import auto_map_headers
from app.services.sample_data import SAMPLE_DATASETS


class TestSheetBridgePipeline(unittest.TestCase):
    def setUp(self) -> None:
        self.tmpdir = tempfile.TemporaryDirectory()
        os.environ["SHEETBRIDGE_DB_PATH"] = os.path.join(self.tmpdir.name, "test.db")
        init_db()

    def tearDown(self) -> None:
        os.environ.pop("SHEETBRIDGE_DB_PATH", None)
        self.tmpdir.cleanup()

    def test_amount_and_currency_parsing(self) -> None:
        cases = [
            ("$1,200.50", (1200.5, "USD", None)),
            ("₹1,25,000", (125000.0, "INR", None)),
            ("€8,400", (8400.0, "EUR", None)),
            ("KWD 1,500", (1500.0, "KWD", None)),
            ("50k", (50000.0, None, None)),
            ("1.250,50", (1250.5, None, None)),
            ("abc", (None, None, "Invalid number: 'abc'")),
        ]
        for raw, expected in cases:
            self.assertEqual(parse_amount_and_currency(raw), expected, f"Failed for {raw!r}")

    def test_date_parsing_including_excel_serial(self) -> None:
        self.assertEqual(clean_date("2027-03-01"), ("2027-03-01", None))
        self.assertEqual(clean_date("15/02/2027"), ("2027-02-15", None))
        self.assertEqual(clean_date("Jan 25, 2027"), ("2027-01-25", None))
        iso, err = clean_date(46450)
        self.assertIsNone(err)
        self.assertRegex(iso, r"^\d{4}-\d{2}-\d{2}$")
        _, bad_err = clean_date("bad-date")
        self.assertIsNotNone(bad_err)

    def test_auto_map_does_not_map_full_name_to_deal_title(self) -> None:
        headers = ["Full_Name", "Email", "Company_Name", "Deal_Value_INR", "CRM_Stage"]
        res = auto_map_headers("deals", headers)
        self.assertEqual(res["mapping"]["Full_Name"], "")
        self.assertEqual(res["mapping"]["Deal_Value_INR"], "value")

    def test_currency_inferred_from_header_and_domain_from_email(self) -> None:
        self.assertEqual(infer_currency_from_header("Deal_Value_INR"), "INR")
        self.assertEqual(infer_currency_from_header("Amount_USD"), "USD")
        self.assertIsNone(infer_currency_from_header("Amount"))
        rec, errs, _, _, _ = map_and_clean_row(
            {"Deal Name": "Pilot", "Deal_Value_INR": "50000"},
            {"Deal Name": "title", "Deal_Value_INR": "value"},
            "deals",
            CleanOptions(),
        )
        self.assertEqual(errs, [])
        self.assertEqual(rec["currency"], "INR")
        self.assertEqual(extract_corporate_domain("priya@meridian.io"), "meridian.io")
        self.assertEqual(extract_corporate_domain("manish@gmail.com"), "")

    def test_domain_normalization(self) -> None:
        self.assertEqual(clean_domain("https://www.meridian.io/about"), "meridian.io")
        self.assertEqual(clean_domain("www.northstar-ops.com"), "northstar-ops.com")

    def test_email_typo_suggestions(self) -> None:
        fix1, r1 = suggest_email_fix("elena@@kestrel.ai")
        self.assertEqual(fix1, "elena@kestrel.ai")
        self.assertIn("@", r1 or "")
        fix2, r2 = suggest_email_fix("david@gmial.com")
        self.assertEqual(fix2, "david@gmail.com")
        self.assertIn("gmial.com", r2 or "")
        fix3, _ = suggest_email_fix("clean@example.com")
        self.assertIsNone(fix3)

    def test_ignored_rows_and_quality_score(self) -> None:
        ds = SAMPLE_DATASETS["contacts"]
        mapping = auto_map_headers("contacts", ds["headers"], ds["rows"])["mapping"]
        with get_conn() as conn:
            preview = preview_import(
                conn,
                entity_type="contacts",
                rows=ds["rows"],
                mapping=mapping,
                duplicate_policy="update",
                clean_options=CleanOptions(),
                ignored_rows=[7],  # ignore Tom Baker (missing email)
            )
            self.assertEqual(preview["summary"]["ignored"], 1)
            self.assertEqual(preview["summary"]["errors"], 1)  # only elena@@kestrel.ai
            self.assertIn("quality", preview)
            self.assertGreaterEqual(preview["quality"]["auto_fixable"], 2)

    def test_auto_map_headers_contacts(self) -> None:
        ds = SAMPLE_DATASETS["contacts"]
        res = auto_map_headers("contacts", ds["headers"], ds["rows"])
        m = res["mapping"]
        self.assertEqual(m["Full Name"], "full_name")
        self.assertEqual(m["Work Email"], "email")
        self.assertEqual(m["Mobile"], "phone")
        self.assertEqual(m["Organization"], "company_name")
        self.assertEqual(m["Designation"], "job_title")
        # Ensure no duplicate field assignments
        assigned = [v for v in m.values() if v]
        self.assertEqual(len(assigned), len(set(assigned)))

    def test_contacts_import_error_csv_and_rollback(self) -> None:
        ds = SAMPLE_DATASETS["contacts"]
        mapping = auto_map_headers("contacts", ds["headers"], ds["rows"])["mapping"]
        opts = CleanOptions()

        with get_conn() as conn:
            preview = preview_import(
                conn,
                entity_type="contacts",
                rows=ds["rows"],
                mapping=mapping,
                duplicate_policy="update",
                clean_options=opts,
            )
            self.assertEqual(preview["summary"]["total"], 7)
            self.assertEqual(preview["summary"]["errors"], 2)  # bad email + missing email
            self.assertEqual(preview["summary"]["duplicates"], 1)  # duplicate priya

            batch = commit_import(
                conn,
                filename=ds["filename"],
                sheet_name=ds["sheet_name"],
                entity_type="contacts",
                rows=ds["rows"],
                mapping=mapping,
                duplicate_policy="update",
                clean_options=opts,
                skip_invalid=True,
            )
            self.assertEqual(batch["created_count"], 4)
            self.assertEqual(batch["updated_count"], 1)
            self.assertEqual(batch["failed_count"], 2)
            self.assertEqual(batch["status"], "completed_with_errors")

            # Verify error CSV contains headers & both bad rows
            err_csv = build_error_csv(batch)
            self.assertIn("elena@@kestrel.ai", err_csv)
            self.assertIn("Email is required", err_csv)

            # Verify full name split & phone float cleanup
            ananya = conn.execute(
                "SELECT first_name, last_name, phone FROM contacts WHERE email = 'ananya@banyanadvisory.in'"
            ).fetchone()
            self.assertEqual(ananya["first_name"], "Ananya")
            self.assertEqual(ananya["last_name"], "Verma")
            self.assertEqual(ananya["phone"], "912-345-6789")

            # Rollback batch and verify everything is cleanly undone
            rb = rollback_import_batch(conn, batch["id"])
            self.assertFalse(rb["already_rolled_back"])
            self.assertGreaterEqual(rb["deleted"], 4)
            stats = get_crm_stats(conn)
            self.assertEqual(stats["contacts"], 0)
            self.assertEqual(stats["companies"], 0)

    def test_contacts_skip_duplicate_policy(self) -> None:
        ds = SAMPLE_DATASETS["contacts"]
        mapping = auto_map_headers("contacts", ds["headers"], ds["rows"])["mapping"]
        with get_conn() as conn:
            batch = commit_import(
                conn,
                filename=ds["filename"],
                sheet_name="Leads",
                entity_type="contacts",
                rows=ds["rows"],
                mapping=mapping,
                duplicate_policy="skip",
                clean_options=CleanOptions(),
            )
            self.assertEqual(batch["created_count"], 4)
            self.assertEqual(batch["updated_count"], 0)
            self.assertEqual(batch["skipped_count"], 1)
            self.assertEqual(batch["failed_count"], 2)

    def test_deals_multi_currency_rollups(self) -> None:
        ds = SAMPLE_DATASETS["deals"]
        mapping = auto_map_headers("deals", ds["headers"], ds["rows"])["mapping"]
        with get_conn() as conn:
            batch = commit_import(
                conn,
                filename=ds["filename"],
                sheet_name="Deals",
                entity_type="deals",
                rows=ds["rows"],
                mapping=mapping,
                duplicate_policy="update",
                clean_options=CleanOptions(),
            )
            self.assertEqual(batch["created_count"], 4)
            self.assertEqual(batch["failed_count"], 1)
            stats = get_crm_stats(conn)
            totals = {r["currency"]: r["total_value"] for r in stats["pipeline_by_currency"]}
            self.assertEqual(totals["USD"], 12500.0)
            self.assertEqual(totals["INR"], 125000.0)
            self.assertEqual(totals["KWD"], 1500.0)
            self.assertEqual(totals["EUR"], 8400.0)

    def test_fuzzy_duplicate_detection(self) -> None:
        rows = [
            {"Full Name": "Priya Sharma", "Email": "priya@meridian.io", "Phone": "+91 9876543210", "Company": "Meridian Design"},
            {"Full Name": "Priya Sharma", "Email": "priya.sharma@meridian.io", "Phone": "987-654-3210", "Company": "Meridian Design"},
        ]
        mapping = auto_map_headers("contacts", list(rows[0].keys()), rows)["mapping"]
        with get_conn() as conn:
            preview = preview_import(
                conn,
                entity_type="contacts",
                rows=rows,
                mapping=mapping,
                duplicate_policy="update",
                clean_options=CleanOptions(),
            )
            self.assertEqual(preview["summary"]["duplicates"], 0)
            self.assertEqual(preview["summary"]["fuzzy_duplicates"], 1)
            second = preview["rows"][1]
            self.assertEqual(second["fuzzy_match_row"], 1)
            self.assertIsNotNone(second["fuzzy_match_reason"])

    def test_note_parser_extracts_leads_and_ignores_phone_as_amount(self) -> None:
        from app.services.note_parser import parse_unstructured_notes

        text = (
            "Met Neha Kulkarni, VP Product at Prism Labs, neha@prismlabs.io, phone +91 9820112233, qualified\n\n"
            "New lead Rahul Verma, rahul@acme.com, phone 9876543210, stage qualified"
        )
        res = parse_unstructured_notes("contacts", text)
        self.assertEqual(res["parsed_count"], 2)
        self.assertEqual(res["rows"][0]["Email"], "neha@prismlabs.io")
        self.assertEqual(res["rows"][0]["Company"], "Prism Labs")
        self.assertEqual(res["rows"][1]["Phone"], "987-654-3210")

        # Verify phone number is NOT parsed as a deal amount
        deal_res = parse_unstructured_notes("deals", "Deal with Prism Labs for CRM Sync ₹4,50,000, phone 9876543210, proposal")
        self.assertEqual(deal_res["rows"][0]["Currency"], "INR")
        self.assertEqual(deal_res["rows"][0]["Deal Value"], "450,000")

    def test_duplicate_merge_transfers_linked_deals(self) -> None:
        from app.services.crm_service import upsert_contact, upsert_deal
        from app.services.merge_service import find_duplicate_groups, merge_contacts

        with get_conn() as conn:
            _, id_a = upsert_contact(conn, {"first_name": "Priya", "last_name": "Sharma", "email": "priya@meridian.io", "phone": "987-654-3210", "company_name": "Meridian Design Co"})
            _, id_b = upsert_contact(conn, {"first_name": "Priya", "last_name": "Sharma", "email": "priya.sharma@meridian.io", "phone": "+91 9876543210", "company_name": "Meridian Design Co", "job_title": "VP Design"})
            _, deal_id = upsert_deal(conn, {"title": "Redesign", "company_name": "Meridian Design Co", "contact_email": "priya.sharma@meridian.io", "value": 5000, "currency": "USD"})

            dups = find_duplicate_groups(conn)
            self.assertEqual(len(dups["contacts"]), 1)

            res = merge_contacts(
                conn,
                primary_id=id_a,
                secondary_id=id_b,
                field_values={
                    "first_name": "Priya",
                    "last_name": "Sharma",
                    "email": "priya@meridian.io",
                    "phone": "+91 9876543210",
                    "job_title": "VP Design",
                    "company_name": "Meridian Design Co",
                    "lead_status": "Qualified",
                    "source": "",
                    "city": "",
                    "country": "",
                    "notes": "",
                },
            )
            self.assertEqual(res["deals_moved"], 1)
            deal = conn.execute("SELECT contact_id, contact_email FROM deals WHERE id = ?", (deal_id,)).fetchone()
            self.assertEqual(deal["contact_id"], id_a)
            self.assertEqual(deal["contact_email"], "priya@meridian.io")
            self.assertEqual(conn.execute("SELECT COUNT(*) FROM contacts").fetchone()[0], 1)

    def test_spa_path_traversal_guard(self) -> None:
        app = create_app()
        route = next((r for r in app.routes if getattr(r, "path", "") == "/{full_path:path}"), None)
        if route is None:
            self.skipTest("frontend/dist not built yet")
        with self.assertRaises(HTTPException) as ctx:
            route.endpoint("api/does-not-exist")
        self.assertEqual(ctx.exception.status_code, 404)
        # Path traversal attempt should never return backend files
        resp = route.endpoint("../../backend/main.py")
        self.assertTrue(str(resp.path).endswith("index.html"))


if __name__ == "__main__":
    unittest.main()
