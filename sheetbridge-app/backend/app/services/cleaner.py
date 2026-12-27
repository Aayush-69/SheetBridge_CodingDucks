from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from typing import Any
from urllib.parse import urlparse

from app.core.config import VALID_CURRENCIES
from app.schemas.models import CleanOptions

CURRENCY_SYMBOLS = {
    "$": "USD",
    "€": "EUR",
    "£": "GBP",
    "₹": "INR",
    "¥": "JPY",
}

CURRENCY_WORD_ALIASES = {
    "RS": "INR",
    "RS.": "INR",
    "RUPEE": "INR",
    "RUPEES": "INR",
    "INR": "INR",
    "USD": "USD",
    "DOLLAR": "USD",
    "DOLLARS": "USD",
    "EUR": "EUR",
    "EURO": "EUR",
    "EUROS": "EUR",
    "GBP": "GBP",
    "POUND": "GBP",
    "POUNDS": "GBP",
    "KWD": "KWD",
    "AED": "AED",
    "SAR": "SAR",
    "CAD": "CAD",
    "AUD": "AUD",
    "SGD": "SGD",
    "JPY": "JPY",
}

STAGE_ALIASES = {
    "new": "New",
    "lead": "New",
    "open": "New",
    "contacted": "Contacted",
    "reached out": "Contacted",
    "qualified": "Qualified",
    "sql": "Qualified",
    "mql": "Qualified",
    "proposal": "Proposal",
    "proposal sent": "Proposal",
    "quote": "Proposal",
    "negotiation": "Negotiation",
    "closing": "Negotiation",
    "won": "Won",
    "closed won": "Won",
    "closed-won": "Won",
    "customer": "Won",
    "lost": "Lost",
    "closed lost": "Lost",
    "closed-lost": "Lost",
}

LEAD_STATUS_ALIASES = {
    "new": "New",
    "fresh": "New",
    "open": "New",
    "working": "Working",
    "contacted": "Working",
    "in progress": "Working",
    "follow up": "Working",
    "qualified": "Qualified",
    "hot": "Qualified",
    "sql": "Qualified",
    "customer": "Customer",
    "won": "Customer",
    "client": "Customer",
    "unqualified": "Unqualified",
    "lost": "Unqualified",
    "dead": "Unqualified",
}

MONTHS = {
    "jan": 1, "january": 1, "feb": 2, "february": 2, "mar": 3, "march": 3,
    "apr": 4, "april": 4, "may": 5, "jun": 6, "june": 6,
    "jul": 7, "july": 7, "aug": 8, "august": 8, "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10, "nov": 11, "november": 11, "dec": 12, "december": 12,
}


def collapse_ws(val: Any) -> str:
    if val is None:
        return ""
    s = str(val)
    return re.sub(r"\s+", " ", s).strip()


def smart_title_case(name: str) -> str:
    if not name:
        return ""
    # Preserve mixed-case names like McDonald, iOS, or short acronyms (<=3 chars uppercase)
    words = name.split(" ")
    out = []
    for w in words:
        if len(w) <= 3 and w.isupper():
            out.append(w)
        elif w.islower() or w.isupper():
            out.append("-".join(p.capitalize() for p in w.split("-")))
        else:
            out.append(w)
    return " ".join(out)


def split_full_name(full_name: str) -> tuple[str, str]:
    cleaned = collapse_ws(full_name)
    if not cleaned:
        return "", ""
    parts = cleaned.split(" ", 1)
    if len(parts) == 1:
        return parts[0], ""
    return parts[0], parts[1]


def clean_email(raw: Any, normalize: bool = True) -> str:
    s = collapse_ws(raw)
    if not s:
        return ""
    if normalize:
        s = s.lower().replace(" ", "")
        # Strip surrounding angle brackets or trailing punctuation
        s = s.strip("<>.,;:\"'")
    return s


def clean_phone(raw: Any, normalize: bool = True) -> str:
    s = collapse_ws(raw)
    if not s:
        return ""
    if not normalize:
        return s
    # Handle float strings exported by Excel like "9876543210.0"
    if re.fullmatch(r"\d+\.0+", s):
        s = s.split(".", 1)[0]
    has_plus = s.startswith("+")
    digits = re.sub(r"\D", "", s)
    if not digits:
        return s
    if has_plus:
        return f"+{digits}"
    if len(digits) == 10:
        return f"{digits[:3]}-{digits[3:6]}-{digits[6:]}"
    return digits


def clean_domain(raw: Any) -> str:
    s = collapse_ws(raw).lower()
    if not s:
        return ""
    if "://" in s:
        host = urlparse(s).netloc
    else:
        host = s.split("/", 1)[0]
    host = host.split(":", 1)[0].strip()
    if host.startswith("www."):
        host = host[4:]
    return host


FREE_EMAIL_PROVIDERS = {
    "gmail.com", "googlemail.com", "yahoo.com", "yahoo.in", "yahoo.co.uk",
    "outlook.com", "hotmail.com", "live.com", "msn.com", "icloud.com",
    "me.com", "aol.com", "protonmail.com", "proton.me", "zoho.com", "mail.com",
    "yandex.com", "rediffmail.com", "gmial.com", "gmal.com",
}


def extract_corporate_domain(email: str) -> str:
    s = collapse_ws(email).lower()
    if not s or "@" not in s or s.count("@") != 1:
        return ""
    domain = s.split("@", 1)[1].strip()
    if not domain or "." not in domain or domain in FREE_EMAIL_PROVIDERS:
        return ""
    return domain


def infer_currency_from_header(header: str) -> str | None:
    if not header:
        return None
    tokens = re.findall(r"[A-Za-z]+", header.upper())
    for tok in reversed(tokens):
        if tok in VALID_CURRENCIES:
            return tok
    return None


def parse_amount_and_currency(raw: Any, default_currency: str = "USD") -> tuple[float | None, str | None, str | None]:
    """
    Parse messy Excel money cells such as:
    '$1,200.50', '₹1,25,000', '€ 950', 'KWD 1500', '50k', 1200, 0
    Returns (amount, detected_currency_or_None, error_or_None).
    """
    if raw is None or raw == "":
        return None, None, None
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        return round(float(raw), 2), None, None

    s = collapse_ws(raw)
    if not s:
        return None, None, None

    detected_cur: str | None = None

    for sym, code in CURRENCY_SYMBOLS.items():
        if sym in s:
            detected_cur = code
            s = s.replace(sym, " ")
            break

    # Check word aliases (e.g. "KWD 1500", "Rs. 50,000", "2000 euros")
    for token in re.findall(r"[A-Za-z]+\.?", s):
        up = token.upper()
        if up in CURRENCY_WORD_ALIASES:
            detected_cur = CURRENCY_WORD_ALIASES[up]
            s = re.sub(rf"\b{re.escape(token)}\b", " ", s, flags=re.IGNORECASE)
            break

    # Handle multiplier suffix k/K/m/M
    mult = 1.0
    m_mult = re.search(r"(\d[\d,.\s]*)\s*([kKmM])\b", s)
    if m_mult:
        s = m_mult.group(1)
        mult = 1000.0 if m_mult.group(2).lower() == "k" else 1_000_000.0

    # Keep digits, comma, dot, minus
    s = s.strip().replace(" ", "")
    if re.fullmatch(r"\([0-9,.\s]+\)", s):
        s = "-" + s[1:-1]

    # European format heuristic: "1.250,50" -> "1250.50"
    if "," in s and "." in s:
        if s.rfind(",") > s.rfind("."):
            s = s.replace(".", "").replace(",", ".")
        else:
            s = s.replace(",", "")
    elif "," in s:
        parts = s.split(",")
        # Single comma with 1-2 trailing digits -> decimal comma ("950,50")
        if len(parts) == 2 and len(parts[1]) in (1, 2):
            s = s.replace(",", ".")
        else:
            # Thousands separator including Indian grouping ("1,25,000" or "1,200")
            s = s.replace(",", "")

    try:
        val = float(s) * mult
        return round(val, 2), detected_cur, None
    except ValueError:
        return None, detected_cur, f"Invalid number: '{raw}'"


def clean_currency(raw: Any, default_currency: str = "USD") -> tuple[str, str | None]:
    s = collapse_ws(raw).upper()
    if not s:
        return default_currency.upper(), None
    if s in CURRENCY_WORD_ALIASES:
        return CURRENCY_WORD_ALIASES[s], None
    if s in CURRENCY_SYMBOLS:
        return CURRENCY_SYMBOLS[s], None
    if s in VALID_CURRENCIES:
        return s, None
    return s, f"Unknown currency code: '{raw}'"


def clean_date(raw: Any) -> tuple[str, str | None]:
    """
    Parse ISO, Excel serial dates (e.g. 46390), DD/MM/YYYY, MM/DD/YYYY, and 'Jan 15 2027'.
    Returns (YYYY-MM-DD, error_or_None).
    """
    if raw is None or raw == "":
        return "", None
    if isinstance(raw, datetime):
        return raw.date().isoformat(), None
    if isinstance(raw, date):
        return raw.isoformat(), None

    # Excel serial date number (1900 epoch with Lotus 1-2-3 leap-year offset)
    if isinstance(raw, (int, float)) and not isinstance(raw, bool):
        num = float(raw)
        if 20000 <= num <= 80000:
            d = date(1899, 12, 30) + timedelta(days=int(num))
            return d.isoformat(), None

    s = collapse_ws(raw)
    if not s:
        return "", None

    if re.fullmatch(r"\d{5}(?:\.0+)?", s):
        num = int(float(s))
        if 20000 <= num <= 80000:
            d = date(1899, 12, 30) + timedelta(days=num)
            return d.isoformat(), None

    # ISO YYYY-MM-DD (or timestamp)
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", s)
    if m:
        try:
            return date(int(m.group(1)), int(m.group(2)), int(m.group(3))).isoformat(), None
        except ValueError:
            return s, f"Invalid date: '{raw}'"

    # Slash or dash numeric: DD/MM/YYYY or MM/DD/YYYY
    m = re.match(r"^(\d{1,2})[/\-](\d{1,2})[/\-](\d{2,4})$", s)
    if m:
        a, b, yr = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if yr < 100:
            yr += 2000
        # If first > 12 it's definitely DD/MM; if second > 12 it's MM/DD; otherwise default DD/MM
        if b > 12 and a <= 12:
            mo, dy = a, b
        else:
            dy, mo = a, b
        try:
            return date(yr, mo, dy).isoformat(), None
        except ValueError:
            return s, f"Invalid date: '{raw}'"

    # "Jan 15, 2027" or "15 January 2027"
    m = re.match(r"^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s*(\d{4})$", s)
    if m and m.group(1).lower() in MONTHS:
        try:
            return date(int(m.group(3)), MONTHS[m.group(1).lower()], int(m.group(2))).isoformat(), None
        except ValueError:
            return s, f"Invalid date: '{raw}'"

    m = re.match(r"^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+),?\s*(\d{4})$", s)
    if m and m.group(2).lower() in MONTHS:
        try:
            return date(int(m.group(3)), MONTHS[m.group(2).lower()], int(m.group(1))).isoformat(), None
        except ValueError:
            return s, f"Invalid date: '{raw}'"

    return s, f"Invalid date format: '{raw}' (expected YYYY-MM-DD)"


EMAIL_DOMAIN_TYPOS = {
    "gmial.com": "gmail.com",
    "gmal.com": "gmail.com",
    "gamil.com": "gmail.com",
    "gnail.com": "gmail.com",
    "gmail.co": "gmail.com",
    "gmail.con": "gmail.com",
    "outlok.com": "outlook.com",
    "outllok.com": "outlook.com",
    "hotmial.com": "hotmail.com",
    "hotmal.com": "hotmail.com",
    "yaho.com": "yahoo.com",
    "yahooo.com": "yahoo.com",
    "iclod.com": "icloud.com",
    "protonmial.com": "protonmail.com",
}


def suggest_email_fix(raw_email: str) -> tuple[str | None, str | None]:
    """Detect common email typos like double '@' or 'gmial.com'. Returns (suggested, reason)."""
    s = collapse_ws(raw_email).lower().replace(" ", "")
    if not s or "@" not in s:
        return None, None
    fixed = s
    reasons: list[str] = []
    if "@@" in fixed or fixed.count("@") > 1:
        parts = [p for p in fixed.split("@") if p]
        if len(parts) >= 2:
            fixed = f"{parts[0]}@{parts[-1]}"
            reasons.append("Removed duplicate '@'")
    if "@" in fixed:
        local, domain = fixed.rsplit("@", 1)
        if domain in EMAIL_DOMAIN_TYPOS:
            fixed = f"{local}@{EMAIL_DOMAIN_TYPOS[domain]}"
            reasons.append(f"Typo '{domain}' → '{EMAIL_DOMAIN_TYPOS[domain]}'")
        elif ".." in domain:
            fixed = f"{local}@{re.sub(r'\.{2,}', '.', domain)}"
            reasons.append("Removed double dot in domain")
    if fixed != s and reasons:
        return fixed, "; ".join(reasons)
    return None, None


def map_and_clean_row(
    raw_row: dict[str, Any],
    mapping: dict[str, str],
    entity_type: str,
    options: CleanOptions,
) -> tuple[dict[str, Any], list[str], list[str], list[dict[str, str]], list[dict[str, str]]]:
    """
    Apply column mapping and cleaning options to a single uploaded row.
    Returns (cleaned_record, parse_errors, cleaning_notes, diffs, suggestions).
    """
    record: dict[str, Any] = {}
    parse_errors: list[str] = []
    notes: list[str] = []
    diffs: list[dict[str, str]] = []
    suggestions: list[dict[str, str]] = []

    def add_diff(field: str, before: Any, after: Any, reason: str) -> None:
        b = str(before if before is not None else "")
        a = str(after if after is not None else "")
        if b != a:
            diffs.append({"field": field, "before": b, "after": a, "reason": reason})

    # Track the source column header for deal value so headers like "Deal_Value_INR" infer currency
    value_source_header = ""
    for src_col, target_field in mapping.items():
        if not target_field:
            continue
        if target_field == "value":
            value_source_header = src_col
        raw_val = raw_row.get(src_col)
        if raw_val is None or (isinstance(raw_val, str) and not raw_val.strip()):
            continue

        # Merge multiple source columns if user intentionally mapped two into notes
        if target_field == "notes" and record.get("notes"):
            record["notes"] = f"{record['notes']} | {collapse_ws(raw_val)}"
        else:
            record[target_field] = raw_val

    # Snapshot originals before cleaning so we can render accurate Before -> After diffs
    original_snapshot = {k: v for k, v in record.items()}

    # Trim whitespace across string values
    if options.trim_whitespace:
        for k, v in list(record.items()):
            if isinstance(v, str):
                cleaned = collapse_ws(v)
                if cleaned != v:
                    notes.append(f"Trimmed {k}")
                record[k] = cleaned

    # Entity-specific cleaning
    if entity_type == "contacts":
        if options.split_full_name and record.get("full_name"):
            orig_full = str(original_snapshot.get("full_name", record["full_name"]))
            fn, ln = split_full_name(str(record["full_name"]))
            if not record.get("first_name") and fn:
                record["first_name"] = fn
            if not record.get("last_name") and ln:
                record["last_name"] = ln
            notes.append("Split full name")
            add_diff("name", orig_full, f"{fn} {ln}".strip(), "Split into first & last name")
        record.pop("full_name", None)

        if options.title_case_names:
            for nf in ("first_name", "last_name"):
                if record.get(nf):
                    before = str(record[nf])
                    tc = smart_title_case(before)
                    if tc != before:
                        notes.append(f"Title-cased {nf}")
                        add_diff(nf, before, tc, "Title case")
                    record[nf] = tc

        if "email" in record:
            orig_em = str(original_snapshot.get("email", record["email"]))
            em = clean_email(record["email"], normalize=options.normalize_email)
            if em != orig_em:
                notes.append("Normalized email")
                add_diff("email", orig_em, em, "Lowercased & trimmed")
            record["email"] = em
            fix, reason = suggest_email_fix(em)
            if fix:
                suggestions.append({"field": "email", "current": em, "suggested": fix, "reason": reason or "Typo fix"})

        if "phone" in record:
            orig_ph = str(original_snapshot.get("phone", record["phone"]))
            ph = clean_phone(record["phone"], normalize=options.normalize_phone)
            if ph != orig_ph:
                notes.append("Formatted phone")
                add_diff("phone", orig_ph, ph, "Standardized format")
            record["phone"] = ph

        if record.get("lead_status"):
            orig_st = str(record["lead_status"])
            low = orig_st.lower()
            if low in LEAD_STATUS_ALIASES:
                mapped_st = LEAD_STATUS_ALIASES[low]
                if mapped_st != orig_st:
                    notes.append(f"Status -> {mapped_st}")
                    add_diff("lead_status", orig_st, mapped_st, "Canonical status")
                record["lead_status"] = mapped_st
        else:
            record["lead_status"] = "New"

        for k in ("first_name", "last_name", "email", "phone", "job_title", "company_name", "source", "city", "country", "notes"):
            record.setdefault(k, "")

    elif entity_type == "companies":
        if record.get("domain"):
            orig_dom = str(original_snapshot.get("domain", record["domain"]))
            dom = clean_domain(record["domain"])
            if dom != orig_dom:
                notes.append("Normalized domain")
                add_diff("domain", orig_dom, dom, "Stripped protocol/path")
            record["domain"] = dom

        if "email" in record:
            orig_em = str(original_snapshot.get("email", record["email"]))
            em = clean_email(record["email"], normalize=options.normalize_email)
            if em != orig_em:
                add_diff("email", orig_em, em, "Lowercased & trimmed")
            record["email"] = em
            fix, reason = suggest_email_fix(em)
            if fix:
                suggestions.append({"field": "email", "current": em, "suggested": fix, "reason": reason or "Typo fix"})

        if "phone" in record:
            orig_ph = str(original_snapshot.get("phone", record["phone"]))
            ph = clean_phone(record["phone"], normalize=options.normalize_phone)
            if ph != orig_ph:
                add_diff("phone", orig_ph, ph, "Standardized format")
            record["phone"] = ph

        for k in ("name", "domain", "industry", "size", "phone", "email", "city", "country", "owner", "notes"):
            record.setdefault(k, "")

    elif entity_type == "deals":
        detected_currency = None
        if "value" in record and record["value"] not in (None, ""):
            orig_val = original_snapshot.get("value", record["value"])
            amt, detected_currency, err = parse_amount_and_currency(record["value"], options.default_currency)
            if err:
                parse_errors.append(err)
                record["value"] = 0.0
            else:
                if str(orig_val) != str(amt):
                    notes.append("Parsed deal value")
                    add_diff("value", orig_val, f"{amt:,.2f}", "Parsed amount")
                record["value"] = amt if amt is not None else 0.0
        else:
            record["value"] = None

        header_currency = infer_currency_from_header(value_source_header)
        raw_cur = record.get("currency") or detected_currency or header_currency or options.default_currency
        cur, cur_err = clean_currency(raw_cur, options.default_currency)
        if cur_err:
            parse_errors.append(cur_err)
        elif (detected_currency or header_currency) and not record.get("currency"):
            src_reason = "Detected from amount" if detected_currency else f"Detected from '{value_source_header}'"
            notes.append(f"Detected currency {cur}")
            add_diff("currency", "auto", cur, src_reason)
        record["currency"] = cur

        if "contact_email" in record:
            orig_ce = str(original_snapshot.get("contact_email", record["contact_email"]))
            ce = clean_email(record["contact_email"], normalize=options.normalize_email)
            if ce != orig_ce:
                add_diff("contact_email", orig_ce, ce, "Lowercased & trimmed")
            record["contact_email"] = ce
            fix, reason = suggest_email_fix(ce)
            if fix:
                suggestions.append({"field": "contact_email", "current": ce, "suggested": fix, "reason": reason or "Typo fix"})

        if record.get("close_date"):
            orig_cd = original_snapshot.get("close_date", record["close_date"])
            cd, cd_err = clean_date(record["close_date"])
            if cd_err:
                parse_errors.append(cd_err)
            elif cd != str(orig_cd):
                notes.append("Normalized close date")
                add_diff("close_date", orig_cd, cd, "ISO date format")
            record["close_date"] = cd

        if record.get("stage"):
            orig_stage = str(record["stage"])
            low = orig_stage.lower()
            if low in STAGE_ALIASES:
                mapped_stage = STAGE_ALIASES[low]
                if mapped_stage != orig_stage:
                    notes.append(f"Stage -> {mapped_stage}")
                    add_diff("stage", orig_stage, mapped_stage, "Canonical stage")
                record["stage"] = mapped_stage
        else:
            record["stage"] = "New"

        for k in ("title", "company_name", "contact_email", "close_date", "owner", "notes"):
            record.setdefault(k, "")

    return record, parse_errors, notes, diffs, suggestions
