from __future__ import annotations

import json
import sqlite3

from fastapi import APIRouter, HTTPException

from app.core.db import get_conn, json_loads_safe, utc_now
from app.schemas.models import TemplateCreateRequest, TemplateUpdateRequest

router = APIRouter(prefix="/api/templates", tags=["templates"])


def _serialize(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "entity_type": row["entity_type"],
        "mapping": json_loads_safe(row["mapping_json"], {}),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.get("")
def list_templates(entity_type: str | None = None):
    with get_conn() as conn:
        if entity_type:
            rows = conn.execute(
                "SELECT * FROM mapping_templates WHERE entity_type = ? ORDER BY updated_at DESC, id DESC",
                (entity_type,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM mapping_templates ORDER BY updated_at DESC, id DESC"
            ).fetchall()
        return {"templates": [_serialize(r) for r in rows]}


@router.post("")
def create_template(payload: TemplateCreateRequest):
    name = payload.name.strip()
    now = utc_now()
    # Strip ignored mappings so templates stay clean
    clean_map = {k: v for k, v in payload.mapping.items() if v}
    if not clean_map:
        raise HTTPException(status_code=400, detail="Map at least one column before saving a template.")

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM mapping_templates WHERE lower(name) = ? AND entity_type = ?",
            (name.lower(), payload.entity_type),
        ).fetchone()
        if existing:
            conn.execute(
                "UPDATE mapping_templates SET mapping_json = ?, updated_at = ? WHERE id = ?",
                (json.dumps(clean_map), now, existing["id"]),
            )
            row = conn.execute("SELECT * FROM mapping_templates WHERE id = ?", (existing["id"],)).fetchone()
            return _serialize(row)

        cur = conn.execute(
            """
            INSERT INTO mapping_templates (name, entity_type, mapping_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (name, payload.entity_type, json.dumps(clean_map), now, now),
        )
        row = conn.execute("SELECT * FROM mapping_templates WHERE id = ?", (cur.lastrowid,)).fetchone()
        return _serialize(row)


@router.patch("/{template_id}")
def update_template(template_id: int, payload: TemplateUpdateRequest):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM mapping_templates WHERE id = ?", (template_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Template not found")
        new_name = payload.name.strip() if payload.name is not None else row["name"]
        new_map = (
            json.dumps({k: v for k, v in payload.mapping.items() if v})
            if payload.mapping is not None
            else row["mapping_json"]
        )
        try:
            conn.execute(
                "UPDATE mapping_templates SET name = ?, mapping_json = ?, updated_at = ? WHERE id = ?",
                (new_name, new_map, utc_now(), template_id),
            )
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail=f"Template '{new_name}' already exists for this entity.")
        updated = conn.execute("SELECT * FROM mapping_templates WHERE id = ?", (template_id,)).fetchone()
        return _serialize(updated)


@router.delete("/{template_id}")
def delete_template(template_id: int):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM mapping_templates WHERE id = ?", (template_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Template not found")
        return {"deleted": True, "id": template_id}
