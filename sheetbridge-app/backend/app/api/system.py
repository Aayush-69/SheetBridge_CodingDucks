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
