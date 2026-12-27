from __future__ import annotations

import sqlite3

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.core.db import get_conn, utc_now
from app.schemas.models import (
    CompanyCreateRequest,
    CompanyUpdateRequest,
    ContactCreateRequest,
    ContactUpdateRequest,
    DealCreateRequest,
    DealUpdateRequest,
)
from app.services.cleaner import clean_date, clean_domain, clean_email, clean_phone, clean_currency
from app.services.crm_service import _ensure_company, get_crm_stats, upsert_company, upsert_contact, upsert_deal
from app.services.merge_service import find_duplicate_groups, merge_companies, merge_contacts
from app.services.validator import is_valid_email

router = APIRouter(prefix="/api/crm", tags=["crm"])


class MergeRequest(BaseModel):
    entity_type: str
    primary_id: int
    secondary_id: int
    field_values: dict


@router.get("/stats")
def stats():
    with get_conn() as conn:
        return get_crm_stats(conn)


@router.get("/dashboard")
def dashboard():
    with get_conn() as conn:
        base_stats = get_crm_stats(conn)

        lead_breakdown = [
            {"status": r["lead_status"] or "New", "count": r["cnt"]}
            for r in conn.execute(
                "SELECT lead_status, COUNT(*) AS cnt FROM contacts GROUP BY lead_status ORDER BY cnt DESC"
            ).fetchall()
        ]

        top_companies = [
            dict(r)
            for r in conn.execute(
                """
                SELECT c.id, c.name, c.domain, c.industry,
                       (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id) AS contact_count,
                       (SELECT COUNT(*) FROM deals d WHERE d.company_id = c.id) AS deal_count
                FROM companies c
                ORDER BY (contact_count + deal_count * 2) DESC, c.id DESC
                LIMIT 6
                """
            ).fetchall()
        ]

        recent_imports = [
            {
                "id": r["id"],
                "filename": r["filename"],
                "entity_type": r["entity_type"],
                "total_rows": r["total_rows"],
                "created_count": r["created_count"],
                "updated_count": r["updated_count"],
                "skipped_count": r["skipped_count"],
                "failed_count": r["failed_count"],
                "status": r["status"],
                "created_at": r["created_at"],
            }
            for r in conn.execute(
                "SELECT * FROM import_batches ORDER BY id DESC LIMIT 5"
            ).fetchall()
        ]

        totals_row = conn.execute(
            """
            SELECT
                COALESCE(SUM(total_rows), 0) AS total_processed,
                COALESCE(SUM(created_count + updated_count), 0) AS total_succeeded,
                COALESCE(SUM(failed_count), 0) AS total_failed
            FROM import_batches
            WHERE status != 'rolled_back'
            """
        ).fetchone()
        processed = int(totals_row["total_processed"] or 0)
        succeeded = int(totals_row["total_succeeded"] or 0)
        import_success_rate = round((succeeded / processed) * 100) if processed > 0 else 100

        domains_enriched = conn.execute(
            "SELECT COUNT(*) AS cnt FROM companies WHERE domain != '' AND domain IS NOT NULL"
        ).fetchone()["cnt"]

        templates_count = conn.execute("SELECT COUNT(*) AS cnt FROM mapping_templates").fetchone()["cnt"]
        webhooks_count = conn.execute("SELECT COUNT(*) AS cnt FROM webhook_configs").fetchone()["cnt"]
        dups = find_duplicate_groups(conn)

        # Business impact / ROI estimate (2.5 min saved per synced row vs manual CRM copy-paste)
        hours_saved = round((succeeded * 2.5) / 60, 1)
        errors_prevented = int(totals_row["total_failed"] or 0) + int(
            conn.execute("SELECT COALESCE(SUM(skipped_count), 0) FROM import_batches WHERE status != 'rolled_back'").fetchone()[0]
        )

        # Velocity series (chronological last 8 batches)
        velocity = [
            {"batch": f"#{r['id']}", "rows": r["created_count"] + r["updated_count"], "failed": r["failed_count"]}
            for r in reversed(
                conn.execute(
                    "SELECT id, created_count, updated_count, failed_count FROM import_batches ORDER BY id DESC LIMIT 8"
                ).fetchall()
            )
        ]

        # Overall data health score (0-100)
        completeness_penalty = 0
        if base_stats["contacts"] > 0:
            missing_phone = conn.execute("SELECT COUNT(*) FROM contacts WHERE phone = '' OR phone IS NULL").fetchone()[0]
            completeness_penalty = round((missing_phone / base_stats["contacts"]) * 18)
        dup_penalty = min(20, dups["total"] * 4)
        health_score = max(45, min(100, 100 - dup_penalty - completeness_penalty))

        # Deal stage funnel
        stage_order = ["New", "Contacted", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
        stage_funnel = [
            {"stage": s, "count": base_stats["deals_by_stage"].get(s, 0)}
            for s in stage_order
        ]

        return {
            "stats": base_stats,
            "lead_breakdown": lead_breakdown,
            "top_companies": top_companies,
            "recent_imports": recent_imports,
            "stage_funnel": stage_funnel,
            "duplicate_count": dups["total"],
            "health_score": health_score,
            "roi": {
                "hours_saved": hours_saved,
                "errors_prevented": errors_prevented,
                "velocity": velocity,
            },
            "import_metrics": {
                "total_processed": processed,
                "total_succeeded": succeeded,
                "total_failed": int(totals_row["total_failed"] or 0),
                "success_rate": import_success_rate,
                "domains_enriched": domains_enriched,
                "templates_count": templates_count,
                "webhooks_count": webhooks_count,
            },
        }


@router.get("/duplicates")
def list_duplicates():
    with get_conn() as conn:
        return find_duplicate_groups(conn)


@router.post("/duplicates/merge")
def merge_duplicate_records(payload: MergeRequest):
    with get_conn() as conn:
        try:
            if payload.entity_type == "contacts":
                res = merge_contacts(
                    conn,
                    primary_id=payload.primary_id,
                    secondary_id=payload.secondary_id,
                    field_values=payload.field_values,
                )
            elif payload.entity_type == "companies":
                res = merge_companies(
                    conn,
                    primary_id=payload.primary_id,
                    secondary_id=payload.secondary_id,
                    field_values=payload.field_values,
                )
            else:
                raise HTTPException(status_code=400, detail="Merge supported for contacts and companies only.")
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        res["stats"] = get_crm_stats(conn)
        return res


@router.get("/search")
def global_search(q: str = Query(default="")):
    raw = q.strip().lower()
    if not raw:
        return {"contacts": [], "companies": [], "deals": []}
    term = f"%{raw}%"
    with get_conn() as conn:
        contacts = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, first_name, last_name, email, company_name, lead_status
                FROM contacts
                WHERE lower(first_name) LIKE ? OR lower(last_name) LIKE ?
                   OR lower(email) LIKE ? OR lower(company_name) LIKE ?
                LIMIT 6
                """,
                (term, term, term, term),
            ).fetchall()
        ]
        companies = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, name, domain, industry
                FROM companies
                WHERE lower(name) LIKE ? OR lower(domain) LIKE ? OR lower(industry) LIKE ?
                LIMIT 6
                """,
                (term, term, term),
            ).fetchall()
        ]
        deals = [
            dict(r)
            for r in conn.execute(
                """
                SELECT id, title, company_name, value, currency, stage
                FROM deals
                WHERE lower(title) LIKE ? OR lower(company_name) LIKE ? OR lower(owner) LIKE ?
                LIMIT 6
                """,
                (term, term, term),
            ).fetchall()
        ]
        return {"contacts": contacts, "companies": companies, "deals": deals}


@router.get("/contacts/{contact_id}/detail")
def contact_detail(contact_id: int):
    with get_conn() as conn:
        c = conn.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,)).fetchone()
        if not c:
            raise HTTPException(status_code=404, detail="Contact not found")
        company = None
        if c["company_id"]:
            co = conn.execute("SELECT * FROM companies WHERE id = ?", (c["company_id"],)).fetchone()
            company = dict(co) if co else None
        deals = [
            dict(d)
            for d in conn.execute(
                "SELECT * FROM deals WHERE contact_id = ? OR lower(contact_email) = ? ORDER BY updated_at DESC",
                (contact_id, (c["email"] or "").lower()),
            ).fetchall()
        ]
        return {"contact": dict(c), "company": company, "deals": deals}


@router.get("/companies/{company_id}/detail")
def company_detail(company_id: int):
    with get_conn() as conn:
        co = conn.execute("SELECT * FROM companies WHERE id = ?", (company_id,)).fetchone()
        if not co:
            raise HTTPException(status_code=404, detail="Company not found")
        contacts = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM contacts WHERE company_id = ? ORDER BY updated_at DESC, id DESC",
                (company_id,),
            ).fetchall()
        ]
        deals = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM deals WHERE company_id = ? ORDER BY updated_at DESC, id DESC",
                (company_id,),
            ).fetchall()
        ]
        deal_totals = [
            dict(t)
            for t in conn.execute(
                "SELECT currency, ROUND(SUM(value), 2) AS total FROM deals WHERE company_id = ? GROUP BY currency",
                (company_id,),
            ).fetchall()
        ]
        return {"company": dict(co), "contacts": contacts, "deals": deals, "deal_totals": deal_totals}


# ---------------------------------------------------------------------------
# Contacts
# ---------------------------------------------------------------------------
@router.get("/contacts")
def list_contacts(q: str = Query(default="")):
    term = f"%{q.strip().lower()}%"
    with get_conn() as conn:
        if q.strip():
            rows = conn.execute(
                """
                SELECT * FROM contacts
                WHERE lower(first_name) LIKE ? OR lower(last_name) LIKE ?
                   OR lower(email) LIKE ? OR lower(company_name) LIKE ?
                   OR lower(phone) LIKE ?
                ORDER BY updated_at DESC, id DESC
                """,
                (term, term, term, term, term),
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM contacts ORDER BY updated_at DESC, id DESC").fetchall()
        return {"contacts": [dict(r) for r in rows]}


@router.post("/contacts")
def create_contact(payload: ContactCreateRequest):
    email = clean_email(payload.email, True)
    if not is_valid_email(email):
        raise HTTPException(status_code=400, detail=f"Invalid email: '{payload.email}'")
    data = payload.model_dump()
    data["email"] = email
    data["phone"] = clean_phone(payload.phone, True)
    with get_conn() as conn:
        existing = conn.execute("SELECT id FROM contacts WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail=f"Contact with email '{email}' already exists.")
        _, cid = upsert_contact(conn, data, policy="update")
        row = conn.execute("SELECT * FROM contacts WHERE id = ?", (cid,)).fetchone()
        return dict(row)


@router.patch("/contacts/{contact_id}")
def update_contact(contact_id: int, payload: ContactUpdateRequest):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Contact not found")
        fields = payload.model_dump(exclude_unset=True)
        merged = dict(row)
        merged.update(fields)
        if "email" in fields:
            em = clean_email(fields["email"], True)
            if not is_valid_email(em):
                raise HTTPException(status_code=400, detail=f"Invalid email: '{fields['email']}'")
            merged["email"] = em
        if "phone" in fields:
            merged["phone"] = clean_phone(fields["phone"], True)
        if "company_name" in fields:
            comp_id, resolved_co = _ensure_company(conn, fields["company_name"] or "")
            merged["company_id"] = comp_id
            merged["company_name"] = resolved_co
        try:
            conn.execute(
                """
                UPDATE contacts
                SET first_name = ?, last_name = ?, email = ?, phone = ?, job_title = ?,
                    company_id = ?, company_name = ?, lead_status = ?, source = ?, city = ?, country = ?,
                    notes = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    merged["first_name"], merged["last_name"], merged["email"], merged["phone"],
                    merged["job_title"], merged["company_id"], merged["company_name"], merged["lead_status"],
                    merged["source"], merged["city"], merged["country"], merged["notes"],
                    utc_now(), contact_id,
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail=f"Email '{merged['email']}' is already used by another contact.")
        updated = conn.execute("SELECT * FROM contacts WHERE id = ?", (contact_id,)).fetchone()
        return dict(updated)


@router.delete("/contacts/{contact_id}")
def delete_contact(contact_id: int):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM contacts WHERE id = ?", (contact_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Contact not found")
        return {"deleted": True, "id": contact_id}


# ---------------------------------------------------------------------------
# Companies
# ---------------------------------------------------------------------------
@router.get("/companies")
def list_companies(q: str = Query(default="")):
    term = f"%{q.strip().lower()}%"
    with get_conn() as conn:
        base_sql = """
            SELECT c.*,
                   (SELECT COUNT(*) FROM contacts ct WHERE ct.company_id = c.id) AS contact_count,
                   (SELECT COUNT(*) FROM deals d WHERE d.company_id = c.id) AS deal_count
            FROM companies c
        """
        if q.strip():
            rows = conn.execute(
                base_sql + " WHERE lower(c.name) LIKE ? OR lower(c.domain) LIKE ? OR lower(c.industry) LIKE ? ORDER BY c.updated_at DESC, c.id DESC",
                (term, term, term),
            ).fetchall()
        else:
            rows = conn.execute(base_sql + " ORDER BY c.updated_at DESC, c.id DESC").fetchall()

        # Attach per-currency deal totals so currencies are never mixed
        deal_totals = conn.execute(
            """
            SELECT company_id, currency, ROUND(SUM(value), 2) AS total
            FROM deals
            WHERE company_id IS NOT NULL
            GROUP BY company_id, currency
            """
        ).fetchall()
        totals_map: dict[int, list[dict]] = {}
        for dt in deal_totals:
            totals_map.setdefault(dt["company_id"], []).append({"currency": dt["currency"], "total": dt["total"]})

        companies = []
        for r in rows:
            item = dict(r)
            item["deal_totals"] = totals_map.get(r["id"], [])
            companies.append(item)
        return {"companies": companies}


@router.post("/companies")
def create_company(payload: CompanyCreateRequest):
    data = payload.model_dump()
    data["domain"] = clean_domain(payload.domain)
    if data["email"]:
        data["email"] = clean_email(data["email"], True)
        if not is_valid_email(data["email"]):
            raise HTTPException(status_code=400, detail=f"Invalid email: '{payload.email}'")
    data["phone"] = clean_phone(payload.phone, True)
    with get_conn() as conn:
        existing = conn.execute("SELECT id FROM companies WHERE lower(name) = ?", (data["name"].strip().lower(),)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail=f"Company '{data['name']}' already exists.")
        _, cid = upsert_company(conn, data, policy="update")
        row = conn.execute("SELECT * FROM companies WHERE id = ?", (cid,)).fetchone()
        item = dict(row)
        item["contact_count"] = 0
        item["deal_count"] = 0
        item["deal_totals"] = []
        return item


@router.patch("/companies/{company_id}")
def update_company(company_id: int, payload: CompanyUpdateRequest):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM companies WHERE id = ?", (company_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Company not found")
        fields = payload.model_dump(exclude_unset=True)
        merged = dict(row)
        merged.update(fields)
        if "domain" in fields:
            merged["domain"] = clean_domain(fields["domain"])
        if "email" in fields and fields["email"]:
            em = clean_email(fields["email"], True)
            if not is_valid_email(em):
                raise HTTPException(status_code=400, detail=f"Invalid email: '{fields['email']}'")
            merged["email"] = em
        try:
            conn.execute(
                """
                UPDATE companies
                SET name = ?, domain = ?, industry = ?, size = ?, phone = ?, email = ?,
                    city = ?, country = ?, owner = ?, notes = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    merged["name"], merged["domain"], merged["industry"], merged["size"],
                    merged["phone"], merged["email"], merged["city"], merged["country"],
                    merged["owner"], merged["notes"], utc_now(), company_id,
                ),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="A company with that name or domain already exists.")
        updated = conn.execute("SELECT * FROM companies WHERE id = ?", (company_id,)).fetchone()
        return dict(updated)


@router.delete("/companies/{company_id}")
def delete_company(company_id: int):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM companies WHERE id = ?", (company_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Company not found")
        return {"deleted": True, "id": company_id}


# ---------------------------------------------------------------------------
# Deals
# ---------------------------------------------------------------------------
@router.get("/deals")
def list_deals(q: str = Query(default=""), stage: str = Query(default="")):
    with get_conn() as conn:
        clauses = []
        params: list[str] = []
        if q.strip():
            term = f"%{q.strip().lower()}%"
            clauses.append("(lower(title) LIKE ? OR lower(company_name) LIKE ? OR lower(contact_email) LIKE ? OR lower(owner) LIKE ?)")
            params.extend([term, term, term, term])
        if stage.strip():
            clauses.append("stage = ?")
            params.append(stage.strip())
        where_sql = (" WHERE " + " AND ".join(clauses)) if clauses else ""
        rows = conn.execute(
            f"SELECT * FROM deals{where_sql} ORDER BY updated_at DESC, id DESC",
            params,
        ).fetchall()
        totals = conn.execute(
            f"""
            SELECT currency, COUNT(*) AS deal_count, ROUND(SUM(value), 2) AS total_value
            FROM deals{where_sql}
            GROUP BY currency
            ORDER BY total_value DESC
            """,
            params,
        ).fetchall()
        return {"deals": [dict(r) for r in rows], "totals_by_currency": [dict(t) for t in totals]}


@router.post("/deals")
def create_deal(payload: DealCreateRequest):
    cur_code, cur_err = clean_currency(payload.currency)
    if cur_err:
        raise HTTPException(status_code=400, detail=cur_err)
    cd, cd_err = clean_date(payload.close_date)
    if cd_err:
        raise HTTPException(status_code=400, detail=cd_err)
    if payload.contact_email and not is_valid_email(clean_email(payload.contact_email, True)):
        raise HTTPException(status_code=400, detail=f"Invalid contact email: '{payload.contact_email}'")
    data = payload.model_dump()
    data["currency"] = cur_code
    data["close_date"] = cd
    data["value"] = max(0.0, round(float(payload.value), 2))
    with get_conn() as conn:
        _, did = upsert_deal(conn, data, policy="create")
        row = conn.execute("SELECT * FROM deals WHERE id = ?", (did,)).fetchone()
        return dict(row)


@router.patch("/deals/{deal_id}")
def update_deal(deal_id: int, payload: DealUpdateRequest):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM deals WHERE id = ?", (deal_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Deal not found")
        fields = payload.model_dump(exclude_unset=True)
        merged = dict(row)
        merged.update(fields)
        if "currency" in fields:
            cur_code, cur_err = clean_currency(fields["currency"])
            if cur_err:
                raise HTTPException(status_code=400, detail=cur_err)
            merged["currency"] = cur_code
        if "close_date" in fields:
            cd, cd_err = clean_date(fields["close_date"])
            if cd_err:
                raise HTTPException(status_code=400, detail=cd_err)
            merged["close_date"] = cd
        if "value" in fields and fields["value"] is not None:
            if float(fields["value"]) < 0:
                raise HTTPException(status_code=400, detail="Deal value cannot be negative")
            merged["value"] = round(float(fields["value"]), 2)
        if "company_name" in fields:
            comp_id, resolved_co = _ensure_company(conn, fields["company_name"] or "")
            merged["company_id"] = comp_id
            merged["company_name"] = resolved_co
        if "contact_email" in fields:
            ce = clean_email(fields["contact_email"] or "", True)
            merged["contact_email"] = ce
            if ce:
                c = conn.execute("SELECT id FROM contacts WHERE lower(email) = ?", (ce,)).fetchone()
                merged["contact_id"] = c["id"] if c else None
            else:
                merged["contact_id"] = None
        conn.execute(
            """
            UPDATE deals
            SET title = ?, company_id = ?, company_name = ?, contact_id = ?, contact_email = ?,
                value = ?, currency = ?, stage = ?, close_date = ?, owner = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                merged["title"], merged["company_id"], merged["company_name"],
                merged["contact_id"], merged["contact_email"],
                merged["value"], merged["currency"], merged["stage"], merged["close_date"],
                merged["owner"], merged["notes"], utc_now(), deal_id,
            ),
        )
        updated = conn.execute("SELECT * FROM deals WHERE id = ?", (deal_id,)).fetchone()
        return dict(updated)


@router.delete("/deals/{deal_id}")
def delete_deal(deal_id: int):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM deals WHERE id = ?", (deal_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Deal not found")
        return {"deleted": True, "id": deal_id}
