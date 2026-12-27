from __future__ import annotations

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from app.core.config import EntityType
from app.core.db import get_conn
from app.schemas.models import AutoMapRequest, CommitImportRequest, ValidateImportRequest
from app.services.crm_service import get_crm_stats
from app.services.import_service import (
    build_error_csv,
    commit_import,
    preview_import,
    rollback_import_batch,
    serialize_batch,
)
from app.services.mapper import auto_map_headers
from app.services.note_parser import parse_unstructured_notes

router = APIRouter(prefix="/api/imports", tags=["imports"])


class ParseTextRequest(BaseModel):
    entity_type: EntityType = "contacts"
    text: str = Field(..., min_length=3)


@router.post("/parse-text")
def parse_text(payload: ParseTextRequest):
    return parse_unstructured_notes(payload.entity_type, payload.text)


@router.post("/auto-map")
def auto_map(payload: AutoMapRequest):
    return auto_map_headers(payload.entity_type, payload.headers, payload.sample_rows)


@router.post("/validate")
def validate_batch(payload: ValidateImportRequest):
    with get_conn() as conn:
        return preview_import(
            conn,
            entity_type=payload.entity_type,
            rows=payload.rows,
            mapping=payload.mapping,
            duplicate_policy=payload.duplicate_policy,
            clean_options=payload.clean_options,
            ignored_rows=payload.ignored_rows,
        )


@router.post("/commit")
def commit_batch(payload: CommitImportRequest):
    with get_conn() as conn:
        try:
            batch = commit_import(
                conn,
                filename=payload.filename,
                sheet_name=payload.sheet_name,
                entity_type=payload.entity_type,
                rows=payload.rows,
                mapping=payload.mapping,
                duplicate_policy=payload.duplicate_policy,
                clean_options=payload.clean_options,
                skip_invalid=payload.skip_invalid,
                ignored_rows=payload.ignored_rows,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        stats = get_crm_stats(conn)
        return {"batch": batch, "stats": stats}


@router.get("")
def list_batches():
    with get_conn() as conn:
        rows = conn.execute("SELECT * FROM import_batches ORDER BY id DESC LIMIT 100").fetchall()
        return {"batches": [serialize_batch(r) for r in rows]}


@router.get("/{batch_id}")
def get_batch(batch_id: int):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM import_batches WHERE id = ?", (batch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Import batch not found")
        return serialize_batch(row)


@router.get("/{batch_id}/errors.csv")
def download_error_csv(batch_id: int):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM import_batches WHERE id = ?", (batch_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Import batch not found")
        batch = serialize_batch(row)
    csv_text = build_error_csv(batch)
    return PlainTextResponse(
        content=csv_text,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="import_{batch_id}_errors.csv"'},
    )


@router.post("/{batch_id}/rollback")
def rollback_batch(batch_id: int):
    with get_conn() as conn:
        try:
            res = rollback_import_batch(conn, batch_id)
        except KeyError as exc:
            raise HTTPException(status_code=404, detail=str(exc))
        res["stats"] = get_crm_stats(conn)
        return res
