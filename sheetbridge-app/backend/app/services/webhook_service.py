from __future__ import annotations

import hashlib
import hmac
import json
import sqlite3
import time
import urllib.error
import urllib.request
from typing import Any

from app.core.db import json_loads_safe, utc_now


def _sign_payload(secret: str, body: bytes) -> str:
    if not secret:
        return ""
    return "sha256=" + hmac.new(secret.encode("utf-8"), body, hashlib.sha256).hexdigest()


def serialize_webhook(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "url": row["url"],
        "has_secret": bool(row["secret"]),
        "enabled": bool(row["enabled"]),
        "auto_push_on_import": bool(row["auto_push_on_import"]),
        "events": json_loads_safe(row["events_json"], ["contacts", "companies", "deals"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


def serialize_delivery(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "webhook_id": row["webhook_id"],
        "webhook_name": row["webhook_name"],
        "url": row["url"],
        "event_type": row["event_type"],
        "status_code": row["status_code"],
        "latency_ms": row["latency_ms"],
        "success": bool(row["success"]),
        "response_preview": row["response_preview"],
        "payload": json_loads_safe(row["payload_json"], {}),
        "created_at": row["created_at"],
    }


def dispatch_webhook(
    conn: sqlite3.Connection,
    *,
    webhook_id: int | None,
    webhook_name: str,
    url: str,
    secret: str,
    event_type: str,
    payload: dict[str, Any],
    timeout: int = 8,
) -> dict[str, Any]:
    body = json.dumps(payload, default=str).encode("utf-8")
    headers = {
        "Content-Type": "application/json",
        "User-Agent": "SheetBridge-Webhook/2.0",
        "X-SheetBridge-Event": event_type,
    }
    sig = _sign_payload(secret, body)
    if sig:
        headers["X-SheetBridge-Signature"] = sig

    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    start = time.perf_counter()
    status_code: int | None = None
    success = 0
    response_preview = ""

    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            status_code = resp.status
            raw = resp.read(1200)
            response_preview = raw.decode("utf-8", errors="replace")
            success = 1 if 200 <= resp.status < 300 else 0
    except urllib.error.HTTPError as exc:
        status_code = exc.code
        try:
            response_preview = exc.read(1200).decode("utf-8", errors="replace")
        except Exception:
            response_preview = str(exc.reason)
    except Exception as exc:
        response_preview = f"Connection error: {exc}"

    latency_ms = int((time.perf_counter() - start) * 1000)
    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO webhook_deliveries (
            webhook_id, webhook_name, url, event_type, status_code, latency_ms,
            success, response_preview, payload_json, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            webhook_id,
            webhook_name,
            url,
            event_type,
            status_code,
            latency_ms,
            success,
            response_preview[:1000],
            json.dumps(payload, default=str),
            now,
        ),
    )
    row = conn.execute("SELECT * FROM webhook_deliveries WHERE id = ?", (cur.lastrowid,)).fetchone()
    return serialize_delivery(row)


def push_import_event(conn: sqlite3.Connection, batch: dict[str, Any]) -> list[dict[str, Any]]:
    hooks = conn.execute(
        "SELECT * FROM webhook_configs WHERE enabled = 1 AND auto_push_on_import = 1"
    ).fetchall()
    if not hooks:
        return []

    entity = batch["entity_type"]
    deliveries: list[dict[str, Any]] = []
    for h in hooks:
        events = json_loads_safe(h["events_json"], ["contacts", "companies", "deals"])
        if entity not in events and "*" not in events:
            continue
        payload = {
            "event": f"import.{entity}.completed",
            "batch_id": batch["id"],
            "filename": batch["filename"],
            "entity_type": entity,
            "summary": {
                "total": batch["total_rows"],
                "created": batch["created_count"],
                "updated": batch["updated_count"],
                "skipped": batch["skipped_count"],
                "failed": batch["failed_count"],
            },
            "timestamp": utc_now(),
        }
        deliveries.append(
            dispatch_webhook(
                conn,
                webhook_id=h["id"],
                webhook_name=h["name"],
                url=h["url"],
                secret=h["secret"],
                event_type=payload["event"],
                payload=payload,
            )
        )
    return deliveries
