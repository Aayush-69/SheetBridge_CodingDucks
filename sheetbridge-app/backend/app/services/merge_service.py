from __future__ import annotations

import re
import sqlite3
from typing import Any

from app.core.db import utc_now


def _norm_phone(raw: str | None) -> str:
    d = re.sub(r"\D", "", raw or "")
    return d[-10:] if len(d) >= 10 else d


def find_duplicate_groups(conn: sqlite3.Connection) -> dict[str, Any]:
    """
    Scan the live CRM for candidate duplicate pairs across Contacts and Companies:
    - Contacts: matching name+company OR matching last-10 phone digits
    - Companies: matching normalized name prefix/core OR matching domain
    """
    contact_rows = [dict(r) for r in conn.execute("SELECT * FROM contacts ORDER BY id ASC").fetchall()]
    contact_pairs: list[dict[str, Any]] = []
    seen_pairs: set[tuple[int, int]] = set()

    for i in range(len(contact_rows)):
        a = contact_rows[i]
        a_name = f"{a.get('first_name', '')} {a.get('last_name', '')}".strip().lower()
        a_co = (a.get("company_name") or "").strip().lower()
        a_ph = _norm_phone(a.get("phone"))
        for j in range(i + 1, len(contact_rows)):
            b = contact_rows[j]
            b_name = f"{b.get('first_name', '')} {b.get('last_name', '')}".strip().lower()
            b_co = (b.get("company_name") or "").strip().lower()
            b_ph = _norm_phone(b.get("phone"))

            reasons: list[str] = []
            confidence = 0
            if a_name and a_name == b_name and a_co and a_co == b_co:
                reasons.append("Same name & company")
                confidence = max(confidence, 92)
            elif a_name and a_name == b_name and len(a_name) >= 6:
                reasons.append("Identical full name")
                confidence = max(confidence, 74)
            if len(a_ph) == 10 and a_ph == b_ph:
                reasons.append("Matching phone number")
                confidence = max(confidence, 95)

            if reasons and (a["id"], b["id"]) not in seen_pairs:
                seen_pairs.add((a["id"], b["id"]))
                contact_pairs.append({
                    "pair_id": f"contact-{a['id']}-{b['id']}",
                    "entity_type": "contacts",
                    "confidence": confidence,
                    "reasons": reasons,
                    "record_a": a,
                    "record_b": b,
                })

    # Companies: detect similar core names (e.g., "Meridian Design" vs "Meridian Design Co")
    company_rows = [dict(r) for r in conn.execute("SELECT * FROM companies ORDER BY id ASC").fetchall()]
    company_pairs: list[dict[str, Any]] = []

    def core_company(name: str) -> str:
        s = re.sub(r"[^a-z0-9 ]+", " ", (name or "").lower())
        s = re.sub(r"\b(inc|llc|ltd|co|corp|corporation|pvt|private|limited|solutions|group|technologies|tech)\b", "", s)
        return re.sub(r"\s+", " ", s).strip()

    for i in range(len(company_rows)):
        a = company_rows[i]
        a_core = core_company(a.get("name", ""))
        a_dom = (a.get("domain") or "").strip().lower()
        for j in range(i + 1, len(company_rows)):
            b = company_rows[j]
            b_core = core_company(b.get("name", ""))
            b_dom = (b.get("domain") or "").strip().lower()
            reasons = []
            confidence = 0
            if a_dom and a_dom == b_dom:
                reasons.append("Same domain")
                confidence = 99
            elif a_core and b_core and a_core == b_core and len(a_core) >= 4:
                reasons.append("Similar company name")
                confidence = 88
            if reasons:
                company_pairs.append({
                    "pair_id": f"company-{a['id']}-{b['id']}",
                    "entity_type": "companies",
                    "confidence": confidence,
                    "reasons": reasons,
                    "record_a": a,
                    "record_b": b,
                })

    contact_pairs.sort(key=lambda x: x["confidence"], reverse=True)
    company_pairs.sort(key=lambda x: x["confidence"], reverse=True)
    return {
        "contacts": contact_pairs,
        "companies": company_pairs,
        "total": len(contact_pairs) + len(company_pairs),
    }


def merge_contacts(
    conn: sqlite3.Connection,
    *,
    primary_id: int,
    secondary_id: int,
    field_values: dict[str, Any],
) -> dict[str, Any]:
    if primary_id == secondary_id:
        raise ValueError("Cannot merge a contact with itself.")
    primary = conn.execute("SELECT * FROM contacts WHERE id = ?", (primary_id,)).fetchone()
    secondary = conn.execute("SELECT * FROM contacts WHERE id = ?", (secondary_id,)).fetchone()
    if not primary or not secondary:
        raise KeyError("One or both contacts were not found.")

    allowed = (
        "first_name", "last_name", "email", "phone", "job_title",
        "company_name", "lead_status", "source", "city", "country", "notes",
    )
    merged = {k: field_values.get(k, primary[k]) for k in allowed}

    # Transfer linked deals from secondary -> primary so zero pipeline history is lost
    deals_moved = conn.execute(
        "UPDATE deals SET contact_id = ?, contact_email = ? WHERE contact_id = ?",
        (primary_id, merged["email"], secondary_id),
    ).rowcount

    # Delete secondary first in case user picked secondary's unique email for primary
    conn.execute("DELETE FROM contacts WHERE id = ?", (secondary_id,))

    # Update primary record
    company_id = primary["company_id"] or secondary["company_id"]
    if merged["company_name"]:
        co = conn.execute(
            "SELECT id FROM companies WHERE lower(name) = ?",
            (str(merged["company_name"]).strip().lower(),),
        ).fetchone()
        if co:
            company_id = co["id"]

    conn.execute(
        """
        UPDATE contacts
        SET first_name = ?, last_name = ?, email = ?, phone = ?, job_title = ?,
            company_id = ?, company_name = ?, lead_status = ?, source = ?,
            city = ?, country = ?, notes = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            merged["first_name"], merged["last_name"], merged["email"], merged["phone"],
            merged["job_title"], company_id, merged["company_name"], merged["lead_status"],
            merged["source"], merged["city"], merged["country"], merged["notes"],
            utc_now(), primary_id,
        ),
    )
    updated = conn.execute("SELECT * FROM contacts WHERE id = ?", (primary_id,)).fetchone()
    return {"merged": dict(updated), "removed_id": secondary_id, "deals_moved": deals_moved}


def merge_companies(
    conn: sqlite3.Connection,
    *,
    primary_id: int,
    secondary_id: int,
    field_values: dict[str, Any],
) -> dict[str, Any]:
    if primary_id == secondary_id:
        raise ValueError("Cannot merge a company with itself.")
    primary = conn.execute("SELECT * FROM companies WHERE id = ?", (primary_id,)).fetchone()
    secondary = conn.execute("SELECT * FROM companies WHERE id = ?", (secondary_id,)).fetchone()
    if not primary or not secondary:
        raise KeyError("One or both companies were not found.")

    allowed = ("name", "domain", "industry", "size", "phone", "email", "city", "country", "owner", "notes")
    merged = {k: field_values.get(k, primary[k]) for k in allowed}

    contacts_moved = conn.execute(
        "UPDATE contacts SET company_id = ?, company_name = ? WHERE company_id = ?",
        (primary_id, merged["name"], secondary_id),
    ).rowcount
    deals_moved = conn.execute(
        "UPDATE deals SET company_id = ?, company_name = ? WHERE company_id = ?",
        (primary_id, merged["name"], secondary_id),
    ).rowcount

    conn.execute("DELETE FROM companies WHERE id = ?", (secondary_id,))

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
            merged["owner"], merged["notes"], utc_now(), primary_id,
        ),
    )
    updated = conn.execute("SELECT * FROM companies WHERE id = ?", (primary_id,)).fetchone()
    return {
        "merged": dict(updated),
        "removed_id": secondary_id,
        "contacts_moved": contacts_moved,
        "deals_moved": deals_moved,
    }
