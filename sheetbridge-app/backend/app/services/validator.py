from __future__ import annotations

import re
import sqlite3
from typing import Any

from app.core.config import VALID_CURRENCIES
from app.services.cleaner import clean_domain

EMAIL_FORMAT_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[A-Za-z]{2,}$")


def is_valid_email(email: str) -> bool:
    if not email:
        return False
    if ".." in email or email.count("@") != 1:
        return False
    return bool(EMAIL_FORMAT_RE.match(email))


def _load_existing_keys(conn: sqlite3.Connection, entity_type: str) -> dict[str, int]:
    """Load lowercase dedupe lookup keys -> existing record ID from SQLite."""
    lookup: dict[str, int] = {}
    if entity_type == "contacts":
        for r in conn.execute("SELECT id, email FROM contacts").fetchall():
            lookup[f"email:{r['email'].strip().lower()}"] = r["id"]
    elif entity_type == "companies":
        for r in conn.execute("SELECT id, name, domain FROM companies").fetchall():
            if r["domain"]:
                lookup[f"domain:{clean_domain(r['domain'])}"] = r["id"]
            if r["name"]:
                lookup[f"name:{r['name'].strip().lower()}"] = r["id"]
    elif entity_type == "deals":
        for r in conn.execute("SELECT id, title, company_name FROM deals").fetchall():
            lookup[f"deal:{r['title'].strip().lower()}|{(r['company_name'] or '').strip().lower()}"] = r["id"]
    return lookup


def _record_dedupe_keys(entity_type: str, rec: dict[str, Any]) -> list[str]:
    keys: list[str] = []
    if entity_type == "contacts":
        em = (rec.get("email") or "").strip().lower()
        if em:
            keys.append(f"email:{em}")
    elif entity_type == "companies":
        dom = clean_domain(rec.get("domain") or "")
        nm = (rec.get("name") or "").strip().lower()
        if dom:
            keys.append(f"domain:{dom}")
        if nm:
            keys.append(f"name:{nm}")
    elif entity_type == "deals":
        title = (rec.get("title") or "").strip().lower()
        co = (rec.get("company_name") or "").strip().lower()
        if title:
            keys.append(f"deal:{title}|{co}")
    return keys


def validate_record(entity_type: str, rec: dict[str, Any], parse_errors: list[str] | None = None) -> list[str]:
    errors = list(parse_errors or [])

    if entity_type == "contacts":
        email = (rec.get("email") or "").strip()
        if not email:
            errors.append("Email is required")
        elif not is_valid_email(email):
            errors.append(f"Invalid email: '{email}'")

        phone = (rec.get("phone") or "").strip()
        if phone:
            digits = re.sub(r"\D", "", phone)
            if len(digits) < 7 or len(digits) > 15:
                errors.append(f"Invalid phone number: '{phone}'")

    elif entity_type == "companies":
        name = (rec.get("name") or "").strip()
        if not name:
            errors.append("Company Name is required")
        em = (rec.get("email") or "").strip()
        if em and not is_valid_email(em):
            errors.append(f"Invalid company email: '{em}'")
        dom = (rec.get("domain") or "").strip()
        if dom and "." not in dom:
            errors.append(f"Invalid domain: '{dom}'")

    elif entity_type == "deals":
        title = (rec.get("title") or "").strip()
        if not title:
            errors.append("Deal Name is required")
        val = rec.get("value")
        if val is None:
            errors.append("Deal Value is required")
        else:
            try:
                num = float(val)
                if num < 0:
                    errors.append("Deal Value cannot be negative")
            except (TypeError, ValueError):
                errors.append(f"Invalid Deal Value: '{val}'")
        cur = (rec.get("currency") or "USD").strip().upper()
        if cur not in VALID_CURRENCIES:
            errors.append(f"Unsupported currency: '{cur}'")
        ce = (rec.get("contact_email") or "").strip()
        if ce and not is_valid_email(ce):
            errors.append(f"Invalid contact email: '{ce}'")

    return errors


def check_duplicates_for_batch(
    conn: sqlite3.Connection,
    entity_type: str,
    records: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """
    Annotate each record with match info (`existing_id`, `in_file_dup_of`).
    """
    existing_lookup = _load_existing_keys(conn, entity_type)
    seen_in_file: dict[str, int] = {}
    results: list[dict[str, Any]] = []

    for idx, rec in enumerate(records):
        keys = _record_dedupe_keys(entity_type, rec)
        existing_id = None
        in_file_dup_of = None

        for k in keys:
            if k in existing_lookup:
                existing_id = existing_lookup[k]
                break
        for k in keys:
            if k in seen_in_file:
                in_file_dup_of = seen_in_file[k]
                break
        if in_file_dup_of is None:
            for k in keys:
                seen_in_file[k] = idx

        results.append({
            "existing_id": existing_id,
            "in_file_dup_of": in_file_dup_of,
            "is_duplicate": existing_id is not None or in_file_dup_of is not None,
        })

    return results, existing_lookup
