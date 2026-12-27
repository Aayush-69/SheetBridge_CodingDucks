from __future__ import annotations

import re
from typing import Any

from app.core.config import CRM_FIELDS

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^\+?[\d\s\-().]{7,20}$")
DOMAIN_RE = re.compile(r"^(https?://)?(www\.)?[a-z0-9\-]+\.[a-z]{2,}(/.*)?$", re.IGNORECASE)

# Synonyms mapped to canonical CRM field keys per entity type.
SYNONYMS: dict[str, dict[str, list[str]]] = {
    "contacts": {
        "first_name": ["first name", "firstname", "first", "fname", "given name", "forename"],
        "last_name": ["last name", "lastname", "last", "lname", "surname", "family name"],
        "full_name": ["full name", "fullname", "name", "contact name", "contact", "person", "client name", "client", "lead name", "lead", "customer name", "customer"],
        "email": ["email", "e-mail", "email address", "mail", "work email", "business email", "contact email", "primary email", "billing email"],
        "phone": ["phone", "phone number", "mobile", "cell", "tel", "telephone", "whatsapp", "contact number", "number", "ph"],
        "job_title": ["job title", "title", "role", "position", "designation", "function"],
        "company_name": ["company", "company name", "organization", "org", "account", "account name", "business", "business name", "employer", "firm"],
        "lead_status": ["lead status", "status", "stage", "lifecycle", "lifecycle stage", "lead stage"],
        "source": ["source", "lead source", "channel", "origin", "utm source", "campaign"],
        "city": ["city", "town", "location", "metro"],
        "country": ["country", "nation", "region"],
        "notes": ["notes", "note", "comments", "comment", "description", "remarks", "info", "details"],
    },
    "companies": {
        "name": ["company", "company name", "name", "organization", "org", "account", "account name", "business", "business name", "firm", "client"],
        "domain": ["domain", "website", "url", "web", "site", "homepage", "company website", "web address"],
        "industry": ["industry", "sector", "vertical", "category", "niche"],
        "size": ["size", "company size", "employees", "headcount", "employee count", "team size", "staff"],
        "phone": ["phone", "phone number", "telephone", "tel", "office phone", "main phone", "contact number"],
        "email": ["email", "e-mail", "company email", "info email", "contact email", "work email", "billing email"],
        "city": ["city", "town", "hq city", "location"],
        "country": ["country", "nation", "region", "hq country"],
        "owner": ["owner", "account owner", "rep", "sales rep", "assigned to", "manager"],
        "notes": ["notes", "note", "comments", "description", "remarks", "about"],
    },
    "deals": {
        "title": ["deal", "deal name", "deal title", "opportunity", "opportunity name", "title", "project", "project name", "item", "service", "line item", "description"],
        "company_name": ["company", "company name", "account", "account name", "organization", "client", "client name", "customer"],
        "contact_email": ["contact email", "email", "e-mail", "client email", "primary email", "billing email", "owner email"],
        "value": ["value", "deal value", "amount", "revenue", "price", "total", "budget", "deal amount", "arr", "mrr", "size", "contract value"],
        "currency": ["currency", "curr", "currency code", "ccy"],
        "stage": ["stage", "deal stage", "pipeline stage", "status", "phase"],
        "close_date": ["close date", "expected close", "closing date", "due date", "due", "target date", "end date", "date"],
        "owner": ["owner", "deal owner", "rep", "sales rep", "assigned to", "assignee"],
        "notes": ["notes", "note", "comments", "description", "remarks", "next steps"],
    },
}


def _normalize_header(h: str) -> str:
    h = (h or "").strip().lower()
    h = re.sub(r"[_\-./]+", " ", h)
    h = re.sub(r"[^a-z0-9 ]+", "", h)
    h = re.sub(r"\s+", " ", h).strip()
    return h


def _score_header(entity_type: str, header: str, field_key: str, synonyms: list[str], samples: list[Any]) -> int:
    norm = _normalize_header(header)
    if not norm:
        return 0

    if entity_type == "deals" and field_key == "title":
        # Never mistake a contact's name column or a deal attribute (value/stage/owner/date/id) for the deal title
        if any(tok in norm for tok in ("full name", "first name", "last name", "contact name", "person name", "client name", "lead name")):
            return 0
        if any(tok in norm.split(" ") for tok in ("value", "amount", "price", "revenue", "total", "stage", "owner", "date", "close", "id", "currency")):
            return 0

    best = 0
    for syn in synonyms:
        if norm == syn:
            best = max(best, 98)
        elif norm.replace(" ", "") == syn.replace(" ", ""):
            best = max(best, 95)
        elif syn in norm.split(" ") and len(syn) >= 3:
            best = max(best, 78)
        elif syn in norm and len(syn) >= 4:
            best = max(best, 70)
        elif norm in syn and len(norm) >= 4:
            best = max(best, 62)

    # Sample-value heuristic boost/fallback
    non_empty = [str(s).strip() for s in samples if s is not None and str(s).strip()][:8]
    if non_empty:
        if field_key in ("email", "contact_email"):
            ratio = sum(1 for s in non_empty if EMAIL_RE.match(s)) / len(non_empty)
            if ratio >= 0.6:
                best = max(best, 88)
        elif field_key == "phone":
            ratio = sum(1 for s in non_empty if PHONE_RE.match(s) and sum(c.isdigit() for c in s) >= 7) / len(non_empty)
            if ratio >= 0.6 and best < 50:
                best = max(best, 72)
        elif field_key == "domain":
            ratio = sum(1 for s in non_empty if DOMAIN_RE.match(s) and "@" not in s) / len(non_empty)
            if ratio >= 0.6:
                best = max(best, 82)
        elif field_key == "currency":
            ratio = sum(1 for s in non_empty if len(s) == 3 and s.isalpha()) / len(non_empty)
            if ratio >= 0.6 and "curr" in norm:
                best = max(best, 90)

    return min(best, 99)


def auto_map_headers(
    entity_type: str,
    headers: list[str],
    sample_rows: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """
    Returns suggested mapping `{source_header: target_field_key}` and per-column confidence metadata.
    Ensures each CRM target field is auto-assigned at most once (highest score wins).
    """
    sample_rows = sample_rows or []
    field_defs = CRM_FIELDS.get(entity_type, [])
    syn_map = SYNONYMS.get(entity_type, {})

    candidates: list[tuple[int, str, str]] = []
    for h in headers:
        samples = [r.get(h) for r in sample_rows]
        for fd in field_defs:
            fkey = fd["key"]
            score = _score_header(entity_type, h, fkey, syn_map.get(fkey, [fkey]), samples)
            if score >= 55:
                candidates.append((score, h, fkey))

    # Assign highest-scoring pairs greedily so no two columns collide on the same target field
    candidates.sort(key=lambda x: x[0], reverse=True)
    assigned_headers: dict[str, tuple[str, int]] = {}
    used_fields: set[str] = set()

    for score, h, fkey in candidates:
        if h in assigned_headers or fkey in used_fields:
            continue
        # Don't map both full_name and first_name/last_name at the same time
        if entity_type == "contacts":
            if fkey == "full_name" and ("first_name" in used_fields or "last_name" in used_fields):
                continue
            if fkey in ("first_name", "last_name") and "full_name" in used_fields:
                continue
        assigned_headers[h] = (fkey, score)
        used_fields.add(fkey)

    mapping: dict[str, str] = {}
    confidence: dict[str, int] = {}
    for h in headers:
        if h in assigned_headers:
            mapping[h] = assigned_headers[h][0]
            confidence[h] = assigned_headers[h][1]
        else:
            mapping[h] = ""
            confidence[h] = 0

    return {
        "mapping": mapping,
        "confidence": confidence,
        "matched_count": sum(1 for v in mapping.values() if v),
        "total_columns": len(headers),
    }
