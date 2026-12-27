from __future__ import annotations

import os
from pathlib import Path
from typing import Literal

BASE_DIR = Path(__file__).resolve().parents[2]
DEFAULT_DB_PATH = BASE_DIR / "sheetbridge.db"
DIST_DIR = (BASE_DIR.parent / "frontend" / "dist").resolve()

ALLOWED_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]

VALID_CURRENCIES = {
    "USD", "EUR", "GBP", "INR", "AED", "SAR", "KWD", "BHD", "QAR", "OMR",
    "CAD", "AUD", "NZD", "SGD", "HKD", "JPY", "CNY", "CHF", "SEK", "NOK",
    "DKK", "ZAR", "BRL", "MXN", "PHP", "IDR", "MYR", "THB", "VND", "KRW",
}

DEAL_STAGES = [
    "New",
    "Contacted",
    "Qualified",
    "Proposal",
    "Negotiation",
    "Won",
    "Lost",
]

LEAD_STATUSES = [
    "New",
    "Working",
    "Qualified",
    "Customer",
    "Unqualified",
]

EntityType = Literal["contacts", "companies", "deals"]


def get_db_path() -> str:
    return os.environ.get("SHEETBRIDGE_DB_PATH", str(DEFAULT_DB_PATH))


# Canonical CRM target field definitions used by UI, auto-mapper, cleaner, and validator.
CRM_FIELDS: dict[str, list[dict]] = {
    "contacts": [
        {"key": "first_name", "label": "First Name", "type": "string", "required": False, "group": "Contact"},
        {"key": "last_name", "label": "Last Name", "type": "string", "required": False, "group": "Contact"},
        {"key": "full_name", "label": "Full Name", "type": "string", "required": False, "group": "Contact", "hint": "Auto-split into first & last name"},
        {"key": "email", "label": "Email", "type": "email", "required": True, "group": "Contact"},
        {"key": "phone", "label": "Phone", "type": "phone", "required": False, "group": "Contact"},
        {"key": "job_title", "label": "Job Title", "type": "string", "required": False, "group": "Contact"},
        {"key": "company_name", "label": "Company", "type": "string", "required": False, "group": "Company Link"},
        {"key": "lead_status", "label": "Lead Status", "type": "string", "required": False, "group": "Pipeline"},
        {"key": "source", "label": "Source", "type": "string", "required": False, "group": "Pipeline"},
        {"key": "city", "label": "City", "type": "string", "required": False, "group": "Location"},
        {"key": "country", "label": "Country", "type": "string", "required": False, "group": "Location"},
        {"key": "notes", "label": "Notes", "type": "string", "required": False, "group": "Other"},
    ],
    "companies": [
        {"key": "name", "label": "Company Name", "type": "string", "required": True, "group": "Company"},
        {"key": "domain", "label": "Website / Domain", "type": "domain", "required": False, "group": "Company"},
        {"key": "industry", "label": "Industry", "type": "string", "required": False, "group": "Company"},
        {"key": "size", "label": "Company Size", "type": "string", "required": False, "group": "Company"},
        {"key": "phone", "label": "Phone", "type": "phone", "required": False, "group": "Contact"},
        {"key": "email", "label": "Company Email", "type": "email", "required": False, "group": "Contact"},
        {"key": "city", "label": "City", "type": "string", "required": False, "group": "Location"},
        {"key": "country", "label": "Country", "type": "string", "required": False, "group": "Location"},
        {"key": "owner", "label": "Account Owner", "type": "string", "required": False, "group": "Other"},
        {"key": "notes", "label": "Notes", "type": "string", "required": False, "group": "Other"},
    ],
    "deals": [
        {"key": "title", "label": "Deal Name", "type": "string", "required": True, "group": "Deal"},
        {"key": "company_name", "label": "Company", "type": "string", "required": False, "group": "Links"},
        {"key": "contact_email", "label": "Contact Email", "type": "email", "required": False, "group": "Links"},
        {"key": "value", "label": "Deal Value", "type": "number", "required": True, "group": "Financials"},
        {"key": "currency", "label": "Currency", "type": "currency", "required": False, "group": "Financials"},
        {"key": "stage", "label": "Stage", "type": "string", "required": False, "group": "Pipeline"},
        {"key": "close_date", "label": "Expected Close Date", "type": "date", "required": False, "group": "Pipeline"},
        {"key": "owner", "label": "Owner", "type": "string", "required": False, "group": "Other"},
        {"key": "notes", "label": "Notes", "type": "string", "required": False, "group": "Other"},
    ],
}
