from __future__ import annotations

import sqlite3
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.core.db import get_conn, utc_now
from app.services.webhook_service import dispatch_webhook, serialize_delivery, serialize_webhook

router = APIRouter(prefix="/api/integrations", tags=["integrations"])


class WebhookCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    url: str = Field(..., min_length=7)
    secret: str = ""
    enabled: bool = True
    auto_push_on_import: bool = True
    events: list[str] = Field(default_factory=lambda: ["contacts", "companies", "deals"])


class WebhookUpdateRequest(BaseModel):
    name: str | None = None
    url: str | None = None
    secret: str | None = None
    enabled: bool | None = None
    auto_push_on_import: bool | None = None
    events: list[str] | None = None


@router.get("/webhooks")
def list_webhooks():
    with get_conn() as conn:
        hooks = conn.execute("SELECT * FROM webhook_configs ORDER BY id DESC").fetchall()
        deliveries = conn.execute("SELECT * FROM webhook_deliveries ORDER BY id DESC LIMIT 40").fetchall()
        return {
            "webhooks": [serialize_webhook(h) for h in hooks],
            "deliveries": [serialize_delivery(d) for d in deliveries],
        }


@router.post("/webhooks")
def create_webhook(payload: WebhookCreateRequest):
    url = payload.url.strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(status_code=400, detail="Webhook URL must start with http:// or https://")
    now = utc_now()
    import json

    with get_conn() as conn:
        cur = conn.execute(
            """
            INSERT INTO webhook_configs (name, url, secret, enabled, auto_push_on_import, events_json, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                url,
                payload.secret.strip(),
                1 if payload.enabled else 0,
                1 if payload.auto_push_on_import else 0,
                json.dumps(payload.events or ["contacts", "companies", "deals"]),
                now,
                now,
            ),
        )
        row = conn.execute("SELECT * FROM webhook_configs WHERE id = ?", (cur.lastrowid,)).fetchone()
        return serialize_webhook(row)


@router.patch("/webhooks/{webhook_id}")
def update_webhook(webhook_id: int, payload: WebhookUpdateRequest):
    import json

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM webhook_configs WHERE id = ?", (webhook_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Webhook not found")
        fields = payload.model_dump(exclude_unset=True)
        url = fields.get("url", row["url"]).strip()
        if not (url.startswith("http://") or url.startswith("https://")):
            raise HTTPException(status_code=400, detail="Webhook URL must start with http:// or https://")
        conn.execute(
            """
            UPDATE webhook_configs
            SET name = ?, url = ?, secret = ?, enabled = ?, auto_push_on_import = ?, events_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                fields.get("name", row["name"]).strip(),
                url,
                fields.get("secret", row["secret"]).strip(),
                1 if fields.get("enabled", bool(row["enabled"])) else 0,
                1 if fields.get("auto_push_on_import", bool(row["auto_push_on_import"])) else 0,
                json.dumps(fields["events"]) if "events" in fields and fields["events"] is not None else row["events_json"],
                utc_now(),
                webhook_id,
            ),
        )
        updated = conn.execute("SELECT * FROM webhook_configs WHERE id = ?", (webhook_id,)).fetchone()
        return serialize_webhook(updated)


@router.delete("/webhooks/{webhook_id}")
def delete_webhook(webhook_id: int):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM webhook_configs WHERE id = ?", (webhook_id,))
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Webhook not found")
        return {"deleted": True, "id": webhook_id}


@router.post("/webhooks/{webhook_id}/test")
def test_webhook(webhook_id: int):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM webhook_configs WHERE id = ?", (webhook_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Webhook not found")
        sample_payload = {
            "event": "sheetbridge.test",
            "message": "Live test delivery from SheetBridge CRM Importer",
            "sample_contact": {
                "first_name": "Priya",
                "last_name": "Sharma",
                "email": "priya@meridian.io",
                "company": "Meridian Design Co",
            },
            "timestamp": utc_now(),
        }
        delivery = dispatch_webhook(
            conn,
            webhook_id=row["id"],
            webhook_name=row["name"],
            url=row["url"],
            secret=row["secret"],
            event_type="sheetbridge.test",
            payload=sample_payload,
        )
        return delivery


@router.post("/webhook-echo")
async def local_webhook_echo(request: Request) -> dict[str, Any]:
    """Built-in echo receiver so teams can test signed webhook delivery offline or during live demos."""
    try:
        body = await request.json()
    except Exception:
        body = {}
    return {
        "received": True,
        "event": request.headers.get("x-sheetbridge-event", "unknown"),
        "signed": bool(request.headers.get("x-sheetbridge-signature")),
        "keys": list(body.keys()) if isinstance(body, dict) else [],
        "echoed_at": utc_now(),
    }
