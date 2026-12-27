from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.core.config import CRM_FIELDS, DEAL_STAGES, LEAD_STATUSES, VALID_CURRENCIES
from app.core.db import get_conn
from app.services.crm_service import get_crm_stats
from app.services.sample_data import SAMPLE_DATASETS

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health():
    return {"status": "ok", "service": "SheetBridge"}


@router.get("/meta")
def get_meta():
    with get_conn() as conn:
        stats = get_crm_stats(conn)
    return {
        "fields": CRM_FIELDS,
        "deal_stages": DEAL_STAGES,
        "lead_statuses": LEAD_STATUSES,
        "currencies": sorted(VALID_CURRENCIES),
        "stats": stats,
    }


@router.get("/sample/{entity_type}")
def get_sample_dataset(entity_type: str):
    ds = SAMPLE_DATASETS.get(entity_type)
    if not ds:
        raise HTTPException(status_code=404, detail=f"No sample dataset for '{entity_type}'")
    return ds


@router.post("/workspace/seed-showcase")
def seed_showcase():
    """Populate a realistic demo workspace in one click (contacts, companies, deals, fuzzy duplicates & template)."""
    import json
    from app.core.db import utc_now
    from app.schemas.models import CleanOptions
    from app.services.import_service import commit_import
    from app.services.mapper import auto_map_headers
    from app.services.sample_data import SAMPLE_DATASETS

    with get_conn() as conn:
        # 1. Import realistic Contacts + intentional fuzzy dup (Priya Sharma alternate email + same phone)
        c_ds = SAMPLE_DATASETS["contacts"]
        c_rows = list(c_ds["rows"]) + [
            {
                "Full Name": "Priya Sharma",
                "Work Email": "priya.sharma@meridian.io",
                "Mobile": "+91 9876543210",
                "Organization": "Meridian Design Co",
                "Designation": "VP Design",
                "Lead Stage": "negotiation",
                "Location": "Mumbai",
                "Comments": "Alternate work alias — fuzzy duplicate demo",
            },
            {
                "Full Name": "Rohan Kapoor",
                "Work Email": "rohan@vertexcloud.io",
                "Mobile": "+91 9811223344",
                "Organization": "Vertex Cloud",
                "Designation": "CTO",
                "Lead Stage": "qualified",
                "Location": "Pune",
                "Comments": "Inbound enterprise lead",
            },
            {
                "Full Name": "Sofia Martinez",
                "Work Email": "sofia@veloce.co",
                "Mobile": "+1 (312) 555-0188",
                "Organization": "Veloce Studio",
                "Designation": "Head of Ops",
                "Lead Stage": "customer",
                "Location": "Chicago",
                "Comments": "Signed annual plan",
            },
        ]
        c_map = auto_map_headers("contacts", c_ds["headers"], c_rows)["mapping"]
        commit_import(
            conn,
            filename="Q1_Inbound_Leads.xlsx",
            sheet_name="Leads",
            entity_type="contacts",
            rows=c_rows,
            mapping=c_map,
            duplicate_policy="update",
            clean_options=CleanOptions(),
        )

        # 2. Import Companies with slight naming variation to showcase Company Merge Studio
        co_rows = [
            {"Account Name": "Meridian Design Co", "Website": "https://meridian.io", "Sector": "Design Agency", "Headcount": "25-50", "HQ City": "Mumbai", "Nation": "India", "Assigned To": "Alex"},
            {"Account Name": "Meridian Design", "Website": "meridian.io", "Sector": "Creative Studio", "Headcount": "40", "HQ City": "Mumbai", "Nation": "India", "Assigned To": "Jordan"},
            {"Account Name": "Northstar Logistics", "Website": "northstar-ops.com", "Sector": "Supply Chain", "Headcount": "200+", "HQ City": "San Francisco", "Nation": "USA", "Assigned To": "Alex"},
            {"Account Name": "Vertex Cloud", "Website": "vertexcloud.io", "Sector": "Cloud SaaS", "Headcount": "80-150", "HQ City": "Pune", "Nation": "India", "Assigned To": "Sam"},
        ]
        co_ds = SAMPLE_DATASETS["companies"]
        co_map = auto_map_headers("companies", co_ds["headers"], co_rows)["mapping"]
        commit_import(
            conn,
            filename="Target_Accounts_2027.xlsx",
            sheet_name="Accounts",
            entity_type="companies",
            rows=co_rows,
            mapping=co_map,
            duplicate_policy="update",
            clean_options=CleanOptions(),
        )

        # 3. Import Deals across 4 currencies & multiple stages for Kanban board
        d_ds = SAMPLE_DATASETS["deals"]
        d_rows = list(d_ds["rows"]) + [
            {"Opportunity": "Vertex Enterprise Rollout", "Account": "Vertex Cloud", "Client Email": "rohan@vertexcloud.io", "Deal Amount": "₹4,50,000", "Stage": "proposal", "Expected Close": "2027-02-20", "Deal Owner": "Alex"},
            {"Opportunity": "Veloce Ops Expansion", "Account": "Veloce Studio", "Client Email": "sofia@veloce.co", "Deal Amount": "$18,000", "Stage": "won", "Expected Close": "2027-01-18", "Deal Owner": "Jordan"},
            {"Opportunity": "Harborline Analytics", "Account": "Harborline Freight", "Client Email": "david@harborline.co", "Deal Amount": "$6,200", "Stage": "contacted", "Expected Close": "2027-03-10", "Deal Owner": "Sam"},
            {"Opportunity": "Meridian Brand Redesign", "Account": "Meridian Design Co", "Client Email": "priya.sharma@meridian.io", "Deal Amount": "$9,500", "Stage": "qualified", "Expected Close": "2027-02-12", "Deal Owner": "Alex"},
        ]
        d_map = auto_map_headers("deals", d_ds["headers"], d_rows)["mapping"]
        commit_import(
            conn,
            filename="Pipeline_Forecast_Q1.xlsx",
            sheet_name="Deals",
            entity_type="deals",
            rows=d_rows,
            mapping=d_map,
            duplicate_policy="update",
            clean_options=CleanOptions(),
        )

        # 4. Save one reusable mapping template
        now = utc_now()
        conn.execute(
            """
            INSERT OR IGNORE INTO mapping_templates (name, entity_type, mapping_json, created_at, updated_at)
            VALUES (?, 'contacts', ?, ?, ?)
            """,
            ("HubSpot Leads Export", json.dumps({k: v for k, v in c_map.items() if v}), now, now),
        )

        stats = get_crm_stats(conn)
    return {"ok": True, "stats": stats}


@router.post("/workspace/reset")
def reset_workspace():
    with get_conn() as conn:
        conn.executescript(
            """
            DELETE FROM webhook_deliveries;
            DELETE FROM import_rollback_items;
            DELETE FROM import_batches;
            DELETE FROM deals;
            DELETE FROM contacts;
            DELETE FROM companies;
            DELETE FROM mapping_templates;
            """
        )
        stats = get_crm_stats(conn)
    return {"ok": True, "stats": stats}
