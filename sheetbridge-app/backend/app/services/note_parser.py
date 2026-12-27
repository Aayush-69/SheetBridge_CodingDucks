from __future__ import annotations

import re
from typing import Any

from app.services.cleaner import (
    clean_domain,
    clean_phone,
    extract_corporate_domain,
    split_full_name,
)

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
URL_RE = re.compile(r"(?:https?://)?(?:www\.)?[a-zA-Z0-9\-]+\.[a-zA-Z]{2,}(?:/[^\s,]*)?")
# Explicit phone pattern (must start with + or follow phone/mob/tel/call/whatsapp or have separators)
LABELED_PHONE_RE = re.compile(
    r"(?:phone|mob(?:ile)?|tel|call|whatsapp|contact|ph|num(?:ber)?)[:\s\-]*([+]?[\d][\d\s\-().]{7,18}\d)",
    re.IGNORECASE,
)
PLUS_PHONE_RE = re.compile(r"\+\d[\d\s\-().]{7,16}\d")
DASHED_PHONE_RE = re.compile(r"\b\d{3}[\s\-]\d{3}[\s\-]\d{4}\b")

# Money patterns REQUIRE a currency symbol, currency code, or explicit multiplier/label so phones never match!
MONEY_PATTERNS = [
    (re.compile(r"\$\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?"), "USD"),
    (re.compile(r"(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?", re.IGNORECASE), "INR"),
    (re.compile(r"€\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?"), "EUR"),
    (re.compile(r"£\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?"), "GBP"),
    (re.compile(r"\b(USD|INR|EUR|GBP|KWD|AED|SAR|CAD|AUD|SGD)\s*([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?", re.IGNORECASE), "CODE_FIRST"),
    (re.compile(r"([\d,]+(?:\.\d{1,2})?)\s*([kKmM])?\s*\b(USD|INR|EUR|GBP|KWD|AED|SAR|CAD|AUD|SGD|euros?|dollars?|rupees?|pounds?)\b", re.IGNORECASE), "CODE_LAST"),
]

CUR_WORD_MAP = {
    "euro": "EUR", "euros": "EUR", "dollar": "USD", "dollars": "USD",
    "rupee": "INR", "rupees": "INR", "pound": "GBP", "pounds": "GBP",
}

ROLE_KEYWORDS = [
    "ceo", "cto", "cfo", "coo", "vp", "founder", "co-founder", "director",
    "head of", "manager", "lead", "partner", "president", "engineer",
    "designer", "analyst", "buyer", "owner", "consultant", "architect",
]


def _extract_money(text: str) -> tuple[str, str]:
    for pat, mode in MONEY_PATTERNS:
        m = pat.search(text)
        if not m:
            continue
        if mode == "CODE_FIRST":
            code = m.group(1).upper()
            raw_num = m.group(2).replace(",", "")
            mult = m.group(3)
        elif mode == "CODE_LAST":
            raw_num = m.group(1).replace(",", "")
            mult = m.group(2)
            word = m.group(3).lower()
            code = CUR_WORD_MAP.get(word, word.upper())
        else:
            code = mode
            raw_num = m.group(1).replace(",", "")
            mult = m.group(2)
        try:
            val = float(raw_num)
            if mult:
                val *= 1000.0 if mult.lower() == "k" else 1_000_000.0
            # Never treat a suspicious 10-digit unformatted phone number as money
            if val >= 1_000_000_000 and not mult:
                continue
            return f"{code} {val:,.2f}" if val % 1 else f"{code} {int(val):,}", code
        except ValueError:
            continue
    return "", ""


def _extract_phone(text: str) -> str:
    m = LABELED_PHONE_RE.search(text)
    if m:
        return clean_phone(m.group(1), True)
    m = PLUS_PHONE_RE.search(text)
    if m:
        return clean_phone(m.group(0), True)
    m = DASHED_PHONE_RE.search(text)
    if m:
        return clean_phone(m.group(0), True)
    # Bare 10-digit Indian/US phone number NOT preceded by currency symbol
    m = re.search(r"(?<![₹$€£\d])([6-9]\d{9})(?!\d)", text)
    if m:
        return clean_phone(m.group(1), True)
    return ""


def _extract_stage(text: str) -> str:
    low = text.lower()
    for word, stage in [
        ("closed won", "Won"), ("closed lost", "Lost"), ("negotiation", "Negotiation"),
        ("proposal", "Proposal"), ("qualified", "Qualified"), ("sql", "Qualified"),
        ("hot", "Qualified"), ("contacted", "Contacted"), ("working", "Working"),
        ("customer", "Customer"), ("won", "Won"), ("lost", "Lost"),
    ]:
        if re.search(rf"\b{re.escape(word)}\b", low):
            return stage
    return ""


def _extract_role(text: str) -> str:
    parts = [p.strip() for p in re.split(r"[,|\n;/]", text) if p.strip()]
    for p in parts:
        low = p.lower()
        if "@" in p or "http" in low or re.search(r"\d{5,}", p):
            continue
        if any(kw in low for kw in ROLE_KEYWORDS) and len(p) <= 45:
            # Strip trailing "at Company"
            p = re.split(r"\s+(?:at|@|from|of)\s+", p, maxsplit=1, flags=re.IGNORECASE)[0].strip()
            return p
    return ""


def _extract_company(text: str, email: str) -> str:
    # Explicit "with/from/at/company: Company"
    m = re.search(
        r"\b(?:with|from|at|company[:\s]+|org(?:anization)?[:\s]+)\s*([A-Z][A-Za-z0-9&.\- ]{1,38}?)(?=(?:,|;|\n|\bemail\b|\bphone\b|\bmob|\btel\b|\bcall\b|\bdeal\b|\bvalue\b|\bstage\b|\bfor\b|\bdue\b|\$|₹|€|£|$))",
        text,
    )
    if m:
        cand = m.group(1).strip(" .,-")
        # Avoid capturing email/currency tokens
        if "@" not in cand and len(cand) >= 2 and cand.upper() not in ("USD", "INR", "EUR", "GBP", "KWD"):
            return cand

    # Fallback: infer from corporate email domain
    dom = extract_corporate_domain(email)
    if dom:
        stem = dom.split(".", 1)[0].replace("-", " ").replace("_", " ")
        return stem.title()
    return ""


def _extract_name(text: str, email: str, company: str, role: str) -> str:
    # Strip common lead verbs
    cleaned = re.sub(
        r"^(?:new\s+lead|add\s+(?:contact|lead)|met|spoke\s+with|call\s+from|hi\s+i(?:'m|\s+am)|from|bill|invoice|deal\s+with)[:\s\-]*",
        "",
        text.strip(),
        flags=re.IGNORECASE,
    )
    # Try first segment before comma/pipe/dash/email/at/from
    m = re.match(
        r"^([A-Za-z][A-Za-z.'\-]+(?:\s+[A-Za-z][A-Za-z.'\-]+){0,2})(?=(?:\s*(?:,|\||\n|–|-|\bat\b|\bfrom\b|\(|<|[A-Za-z0-9._%+\-]+@|\bphone\b|\bmob|\$|₹|€|£|$)))",
        cleaned.strip(),
        flags=re.IGNORECASE,
    )
    if m:
        cand = m.group(1).strip()
        if cand.lower() not in (company.lower(), role.lower()) and not re.search(r"\b(hi|hello|dear|please|thanks|regards)\b", cand.lower()):
            return cand.title()
    if email:
        local = email.split("@", 1)[0]
        parts = [p.capitalize() for p in re.split(r"[._\-+]", local) if p and not p.isdigit()]
        if parts:
            return " ".join(parts[:2])
    return ""


def _extract_deal_title(text: str, company: str) -> str:
    # Prefer "for <project>" first so "Deal with Prism Labs for CRM Sync" yields "CRM Sync"
    m = re.search(
        r"\b(?:for|project[:\s]+|opportunity[:\s]+)\s*([A-Za-z0-9][A-Za-z0-9 &/\-]{2,48}?)(?=(?:,|;|\n|\bemail\b|\bphone\b|\bdue\b|\bstage\b|\bclose\b|\bwith\b|\$|₹|€|£|$))",
        text,
        flags=re.IGNORECASE,
    )
    if not m:
        m = re.search(
            r"\bdeal[:\s]+([A-Za-z0-9][A-Za-z0-9 &/\-]{2,48}?)(?=(?:,|;|\n|\bemail\b|\bphone\b|\bdue\b|\bstage\b|\bclose\b|\bwith\b|\$|₹|€|£|$))",
            text,
            flags=re.IGNORECASE,
        )
    if m:
        t = m.group(1).strip(" .,-")
        if t and "@" not in t:
            return t[0].upper() + t[1:]
    if company:
        return f"{company} Deal"
    return "New Opportunity"


def _split_records(text: str) -> list[str]:
    """Split multi-record pasted notes on blank lines, semicolons, numbered bullets, or standalone lines with emails."""
    raw = text.strip()
    if not raw:
        return []
    # Double newline separates blocks (email signatures / WhatsApp messages)
    blocks = [b.strip() for b in re.split(r"\n\s*\n+", raw) if b.strip()]
    if len(blocks) > 1:
        return blocks
    # Otherwise split line-by-line if multiple lines each contain an email or currency
    lines = [ln.strip(" •-*0123456789.)") for ln in raw.splitlines() if ln.strip()]
    if len(lines) > 1:
        email_lines = sum(1 for ln in lines if EMAIL_RE.search(ln))
        money_lines = sum(1 for ln in lines if _extract_money(ln)[0])
        if email_lines >= 2 or money_lines >= 2:
            return lines
    # Semicolon split
    if ";" in raw and len(raw.split(";")) >= 2:
        parts = [p.strip() for p in raw.split(";") if p.strip()]
        if len(parts) >= 2:
            return parts
    return [raw]


def parse_unstructured_notes(entity_type: str, text: str) -> dict[str, Any]:
    """
    Parse chaotic sales notes, email signatures, or WhatsApp messages into structured
    rows ready for the exact same Map -> Review & Clean -> CRM import pipeline.
    """
    chunks = _split_records(text)
    rows: list[dict[str, Any]] = []

    for chunk in chunks:
        em_m = EMAIL_RE.search(chunk)
        email = em_m.group(0).lower() if em_m else ""
        phone = _extract_phone(chunk)
        money_str, currency = _extract_money(chunk)
        stage = _extract_stage(chunk)
        role = _extract_role(chunk)
        company = _extract_company(chunk, email)
        full_name = _extract_name(chunk, email, company, role)
        first, last = split_full_name(full_name)

        url_cand = ""
        for u in URL_RE.findall(chunk):
            if "@" in u or (email and u.lower() in email):
                continue
            url_cand = clean_domain(u)
            if url_cand:
                break
        if not url_cand:
            url_cand = extract_corporate_domain(email)

        note_snippet = re.sub(r"\s+", " ", chunk).strip()[:160]

        if entity_type == "contacts":
            rows.append({
                "Full Name": f"{first} {last}".strip() or full_name,
                "Email": email,
                "Phone": phone,
                "Company": company,
                "Job Title": role,
                "Lead Status": stage or "New",
                "Source": "AI Text Parse",
                "Notes": note_snippet,
            })
        elif entity_type == "companies":
            rows.append({
                "Company Name": company or full_name or "Unnamed Company",
                "Website": url_cand,
                "Email": email,
                "Phone": phone,
                "Notes": note_snippet,
            })
        else:
            # Deals
            amt_num = ""
            if money_str:
                parts = money_str.split(" ", 1)
                amt_num = parts[1] if len(parts) == 2 else money_str
            rows.append({
                "Deal Name": _extract_deal_title(chunk, company),
                "Company": company,
                "Contact Email": email,
                "Deal Value": amt_num,
                "Currency": currency or "USD",
                "Stage": stage or "Qualified",
                "Notes": note_snippet,
            })

    headers = list(rows[0].keys()) if rows else []
    return {
        "filename": "AI_Parsed_Notes.txt",
        "sheet_name": "Parsed",
        "headers": headers,
        "rows": rows,
        "parsed_count": len(rows),
    }
