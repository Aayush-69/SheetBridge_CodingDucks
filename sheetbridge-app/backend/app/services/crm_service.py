from __future__ import annotations

import json
import sqlite3
from typing import Any

from app.core.db import utc_now
from app.services.cleaner import clean_domain, extract_corporate_domain


def _ensure_company(
    conn: sqlite3.Connection,
    company_name: str,
    batch_id: int | None = None,
    email_hint: str = "",
) -> tuple[int | None, str]:
    name = (company_name or "").strip()
    if not name:
        return None, ""
    inferred_domain = extract_corporate_domain(email_hint)
    existing = conn.execute(
        "SELECT id, name, domain FROM companies WHERE lower(name) = ?",
        (name.lower(),),
    ).fetchone()
    if existing:
        if inferred_domain and not existing["domain"]:
            # Only set domain if not already claimed by another company
            taken = conn.execute(
                "SELECT id FROM companies WHERE lower(domain) = ? AND id != ?",
                (inferred_domain, existing["id"]),
            ).fetchone()
            if not taken:
                conn.execute(
                    "UPDATE companies SET domain = ?, updated_at = ? WHERE id = ?",
                    (inferred_domain, utc_now(), existing["id"]),
                )
        return existing["id"], existing["name"]
    if inferred_domain:
        taken = conn.execute(
            "SELECT id FROM companies WHERE lower(domain) = ?",
            (inferred_domain,),
        ).fetchone()
        if taken:
            inferred_domain = ""
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO companies (name, domain, import_batch_id, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (name, inferred_domain, batch_id, now, now),
    )
    if batch_id is not None:
        conn.execute(
            """
            INSERT INTO import_rollback_items (batch_id, table_name, record_id, action, previous_json)
            VALUES (?, 'companies', ?, 'created', NULL)
            """,
            (batch_id, cur.lastrowid),
        )
    return cur.lastrowid, name


def _record_rollback(
    conn: sqlite3.Connection,
    batch_id: int | None,
    table_name: str,
    record_id: int,
    action: str,
    previous: dict | None = None,
) -> None:
    if batch_id is None:
        return
    conn.execute(
        """
        INSERT INTO import_rollback_items (batch_id, table_name, record_id, action, previous_json)
        VALUES (?, ?, ?, ?, ?)
        """,
        (batch_id, table_name, record_id, action, json.dumps(previous) if previous else None),
    )


def upsert_contact(
    conn: sqlite3.Connection,
    data: dict[str, Any],
    *,
    policy: str = "update",
    batch_id: int | None = None,
) -> tuple[str, int | None]:
    """
    Upsert a contact keyed by email.
    Returns (action: 'created' | 'updated' | 'skipped', contact_id).
    """
    email = (data.get("email") or "").strip().lower()
    existing = conn.execute("SELECT * FROM contacts WHERE lower(email) = ?", (email,)).fetchone()
    company_id, resolved_company = _ensure_company(
        conn, data.get("company_name") or "", batch_id=batch_id, email_hint=email
    )
    now = utc_now()

    if existing:
        if policy == "skip":
            return "skipped", existing["id"]
        if policy == "create":
            # Contacts enforce unique email in SQLite; safely fall back to update or skip
            return "skipped", existing["id"]
        prev = dict(existing)
        merged = {
            "first_name": data.get("first_name") or existing["first_name"],
            "last_name": data.get("last_name") or existing["last_name"],
            "phone": data.get("phone") or existing["phone"],
            "job_title": data.get("job_title") or existing["job_title"],
            "company_id": company_id or existing["company_id"],
            "company_name": resolved_company or existing["company_name"],
            "lead_status": data.get("lead_status") or existing["lead_status"],
            "source": data.get("source") or existing["source"],
            "city": data.get("city") or existing["city"],
            "country": data.get("country") or existing["country"],
            "notes": data.get("notes") or existing["notes"],
        }
        _record_rollback(conn, batch_id, "contacts", existing["id"], "updated", prev)
        conn.execute(
            """
            UPDATE contacts
            SET first_name = ?, last_name = ?, phone = ?, job_title = ?,
                company_id = ?, company_name = ?, lead_status = ?, source = ?,
                city = ?, country = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                merged["first_name"], merged["last_name"], merged["phone"], merged["job_title"],
                merged["company_id"], merged["company_name"], merged["lead_status"], merged["source"],
                merged["city"], merged["country"], merged["notes"], now, existing["id"],
            ),
        )
        return "updated", existing["id"]

    cur = conn.execute(
        """
        INSERT INTO contacts (
            first_name, last_name, email, phone, job_title, company_id, company_name,
            lead_status, source, city, country, notes, import_batch_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            data.get("first_name", ""), data.get("last_name", ""), email,
            data.get("phone", ""), data.get("job_title", ""), company_id, resolved_company,
            data.get("lead_status") or "New", data.get("source", ""),
            data.get("city", ""), data.get("country", ""), data.get("notes", ""),
            batch_id, now, now,
        ),
    )
    _record_rollback(conn, batch_id, "contacts", cur.lastrowid, "created")
    return "created", cur.lastrowid


def upsert_company(
    conn: sqlite3.Connection,
    data: dict[str, Any],
    *,
    policy: str = "update",
    batch_id: int | None = None,
) -> tuple[str, int | None]:
    name = (data.get("name") or "").strip()
    domain = clean_domain(data.get("domain") or "")
    existing = None
    if domain:
        existing = conn.execute("SELECT * FROM companies WHERE lower(domain) = ?", (domain,)).fetchone()
    if not existing and name:
        existing = conn.execute("SELECT * FROM companies WHERE lower(name) = ?", (name.lower(),)).fetchone()
    now = utc_now()

    if existing:
        if policy in ("skip", "create"):
            return "skipped", existing["id"]
        prev = dict(existing)
        _record_rollback(conn, batch_id, "companies", existing["id"], "updated", prev)
        conn.execute(
            """
            UPDATE companies
            SET name = ?, domain = ?, industry = ?, size = ?, phone = ?, email = ?,
                city = ?, country = ?, owner = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name or existing["name"],
                domain or existing["domain"],
                data.get("industry") or existing["industry"],
                data.get("size") or existing["size"],
                data.get("phone") or existing["phone"],
                data.get("email") or existing["email"],
                data.get("city") or existing["city"],
                data.get("country") or existing["country"],
                data.get("owner") or existing["owner"],
                data.get("notes") or existing["notes"],
                now,
                existing["id"],
            ),
        )
        return "updated", existing["id"]

    cur = conn.execute(
        """
        INSERT INTO companies (
            name, domain, industry, size, phone, email, city, country, owner, notes,
            import_batch_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            name, domain, data.get("industry", ""), data.get("size", ""),
            data.get("phone", ""), data.get("email", ""), data.get("city", ""),
            data.get("country", ""), data.get("owner", ""), data.get("notes", ""),
            batch_id, now, now,
        ),
    )
    _record_rollback(conn, batch_id, "companies", cur.lastrowid, "created")
    return "created", cur.lastrowid


def upsert_deal(
    conn: sqlite3.Connection,
    data: dict[str, Any],
    *,
    policy: str = "update",
    batch_id: int | None = None,
) -> tuple[str, int | None]:
    title = (data.get("title") or "").strip()
    company_name = (data.get("company_name") or "").strip()
    contact_email = (data.get("contact_email") or "").strip().lower()
    now = utc_now()

    company_id, resolved_company = _ensure_company(
        conn, company_name, batch_id=batch_id, email_hint=contact_email
    )
    contact_id = None
    if contact_email:
        c = conn.execute("SELECT id, company_id, company_name FROM contacts WHERE lower(email) = ?", (contact_email,)).fetchone()
        if c:
            contact_id = c["id"]
            if not company_id and c["company_id"]:
                company_id = c["company_id"]
                resolved_company = c["company_name"]

    existing = None
    if policy != "create":
        existing = conn.execute(
            "SELECT * FROM deals WHERE lower(title) = ? AND lower(company_name) = ?",
            (title.lower(), resolved_company.lower()),
        ).fetchone()

    if existing:
        if policy == "skip":
            return "skipped", existing["id"]
        prev = dict(existing)
        _record_rollback(conn, batch_id, "deals", existing["id"], "updated", prev)
        conn.execute(
            """
            UPDATE deals
            SET company_id = ?, company_name = ?, contact_id = ?, contact_email = ?,
                value = ?, currency = ?, stage = ?, close_date = ?, owner = ?, notes = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                company_id or existing["company_id"],
                resolved_company or existing["company_name"],
                contact_id or existing["contact_id"],
                contact_email or existing["contact_email"],
                round(float(data.get("value", existing["value"])), 2),
                (data.get("currency") or existing["currency"] or "USD").upper(),
                data.get("stage") or existing["stage"] or "New",
                data.get("close_date") or existing["close_date"],
                data.get("owner") or existing["owner"],
                data.get("notes") or existing["notes"],
                now,
                existing["id"],
            ),
        )
        return "updated", existing["id"]

    cur = conn.execute(
        """
        INSERT INTO deals (
            title, company_id, company_name, contact_id, contact_email, value, currency,
            stage, close_date, owner, notes, import_batch_id, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            title, company_id, resolved_company, contact_id, contact_email,
            round(float(data.get("value") or 0), 2),
            (data.get("currency") or "USD").upper(),
            data.get("stage") or "New",
            data.get("close_date", ""),
            data.get("owner", ""),
            data.get("notes", ""),
            batch_id, now, now,
        ),
    )
    _record_rollback(conn, batch_id, "deals", cur.lastrowid, "created")
    return "created", cur.lastrowid


def get_crm_stats(conn: sqlite3.Connection) -> dict[str, Any]:
    contacts_count = conn.execute("SELECT COUNT(*) AS c FROM contacts").fetchone()["c"]
    companies_count = conn.execute("SELECT COUNT(*) AS c FROM companies").fetchone()["c"]
    deals_count = conn.execute("SELECT COUNT(*) AS c FROM deals").fetchone()["c"]
    imports_count = conn.execute("SELECT COUNT(*) AS c FROM import_batches").fetchone()["c"]

    # Always group deal totals by currency so USD/INR/KWD/EUR are never summed blindly!
    currency_rows = conn.execute(
        """
        SELECT currency, COUNT(*) AS deal_count, ROUND(SUM(value), 2) AS total_value
        FROM deals
        GROUP BY currency
        ORDER BY total_value DESC
        """
    ).fetchall()
    pipeline_by_currency = [dict(r) for r in currency_rows]

    stage_rows = conn.execute(
        """
        SELECT stage, COUNT(*) AS count
        FROM deals
        GROUP BY stage
        """
    ).fetchall()

    from app.services.merge_service import find_duplicate_groups
    dup_total = find_duplicate_groups(conn)["total"]

    return {
        "contacts": contacts_count,
        "companies": companies_count,
        "deals": deals_count,
        "imports": imports_count,
        "duplicates": dup_total,
        "pipeline_by_currency": pipeline_by_currency,
        "deals_by_stage": {r["stage"]: r["count"] for r in stage_rows},
    }
