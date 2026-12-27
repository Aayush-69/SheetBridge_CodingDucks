from __future__ import annotations

import csv
import io
import json
import sqlite3
from typing import Any

from app.core.db import json_loads_safe, utc_now
from app.schemas.models import CleanOptions
from app.services.cleaner import map_and_clean_row
from app.services.crm_service import upsert_company, upsert_contact, upsert_deal
from app.services.validator import check_duplicates_for_batch, validate_record
from app.services.webhook_service import push_import_event


def _compute_quality_score(
    entity_type: str,
    preview_rows: list[dict[str, Any]],
    summary: dict[str, int],
) -> dict[str, Any]:
    active = [r for r in preview_rows if r["status"] != "ignored"]
    if not active:
        return {"score": 100, "grade": "A", "validity": 100, "uniqueness": 100, "completeness": 100, "auto_fixable": 0}

    n = len(active)
    error_count = sum(1 for r in active if r["status"] == "error")
    dup_count = summary.get("duplicates", 0)
    auto_fixable = sum(len(r.get("suggestions") or []) for r in active)

    validity = max(0, round(((n - error_count) / n) * 100))
    uniqueness = max(0, round(((n - dup_count) / n) * 100))

    # Completeness across key fields for the entity
    key_fields = {
        "contacts": ("first_name", "email", "phone", "company_name"),
        "companies": ("name", "domain", "industry", "city"),
        "deals": ("title", "company_name", "value", "close_date"),
    }.get(entity_type, ())
    if key_fields:
        filled = 0
        total_cells = n * len(key_fields)
        for r in active:
            for k in key_fields:
                v = r["data"].get(k)
                if v not in (None, "", 0):
                    filled += 1
        completeness = round((filled / total_cells) * 100) if total_cells else 100
    else:
        completeness = 100

    score = round(validity * 0.50 + uniqueness * 0.25 + completeness * 0.25)
    grade = "A" if score >= 90 else ("B" if score >= 75 else ("C" if score >= 55 else "D"))
    return {
        "score": score,
        "grade": grade,
        "validity": validity,
        "uniqueness": uniqueness,
        "completeness": completeness,
        "auto_fixable": auto_fixable,
    }


def preview_import(
    conn: sqlite3.Connection,
    *,
    entity_type: str,
    rows: list[dict[str, Any]],
    mapping: dict[str, str],
    duplicate_policy: str,
    clean_options: CleanOptions,
    ignored_rows: list[int] | None = None,
) -> dict[str, Any]:
    ignored_set = set(ignored_rows or [])
    cleaned_records: list[dict[str, Any]] = []
    per_row_errors: list[list[str]] = []
    per_row_notes: list[list[str]] = []
    per_row_diffs: list[list[dict[str, str]]] = []
    per_row_suggestions: list[list[dict[str, str]]] = []

    for raw in rows:
        rec, parse_errs, notes, diffs, suggestions = map_and_clean_row(raw, mapping, entity_type, clean_options)
        errs = validate_record(entity_type, rec, parse_errs)
        cleaned_records.append(rec)
        per_row_errors.append(errs)
        per_row_notes.append(notes)
        per_row_diffs.append(diffs)
        per_row_suggestions.append(suggestions)

    dup_infos, _ = check_duplicates_for_batch(conn, entity_type, cleaned_records)

    preview_rows: list[dict[str, Any]] = []
    summary = {"total": len(rows), "valid_new": 0, "valid_update": 0, "duplicates": 0, "fuzzy_duplicates": 0, "skipped": 0, "errors": 0, "ignored": 0}

    for idx, (rec, errs, notes, diffs, suggestions, dup) in enumerate(
        zip(cleaned_records, per_row_errors, per_row_notes, per_row_diffs, per_row_suggestions, dup_infos)
    ):
        row_number = idx + 1
        if row_number in ignored_set:
            status = "ignored"
            summary["ignored"] += 1
        elif errs:
            status = "error"
            summary["errors"] += 1
        elif dup["is_duplicate"]:
            summary["duplicates"] += 1
            if duplicate_policy == "skip":
                status = "skip"
                summary["skipped"] += 1
            elif duplicate_policy == "create" and entity_type in ("contacts", "companies"):
                status = "skip"
                summary["skipped"] += 1
            elif duplicate_policy == "update":
                status = "update"
                summary["valid_update"] += 1
            else:
                status = "new"
                summary["valid_new"] += 1
        else:
            status = "new"
            summary["valid_new"] += 1

        if dup.get("fuzzy_match_reason") and status != "ignored" and status != "error":
            summary["fuzzy_duplicates"] += 1

        preview_rows.append({
            "row_index": row_number,
            "data": rec,
            "status": status,
            "errors": errs,
            "cleaning_notes": notes,
            "diffs": diffs,
            "suggestions": suggestions,
            "existing_id": dup["existing_id"],
            "in_file_dup_of": (dup["in_file_dup_of"] + 1) if dup["in_file_dup_of"] is not None else None,
            "fuzzy_match_reason": dup.get("fuzzy_match_reason"),
            "fuzzy_match_row": (dup["fuzzy_match_row"] + 1) if dup.get("fuzzy_match_row") is not None else None,
            "fuzzy_existing_id": dup.get("fuzzy_existing_id"),
        })

    quality = _compute_quality_score(entity_type, preview_rows, summary)
    return {
        "rows": preview_rows,
        "summary": summary,
        "quality": quality,
    }


def commit_import(
    conn: sqlite3.Connection,
    *,
    filename: str,
    sheet_name: str,
    entity_type: str,
    rows: list[dict[str, Any]],
    mapping: dict[str, str],
    duplicate_policy: str,
    clean_options: CleanOptions,
    skip_invalid: bool = True,
    ignored_rows: list[int] | None = None,
) -> dict[str, Any]:
    preview = preview_import(
        conn,
        entity_type=entity_type,
        rows=rows,
        mapping=mapping,
        duplicate_policy=duplicate_policy,
        clean_options=clean_options,
        ignored_rows=ignored_rows,
    )

    if not skip_invalid and preview["summary"]["errors"] > 0:
        raise ValueError(f"{preview['summary']['errors']} row(s) have validation errors. Fix them or enable skip invalid rows.")

    now = utc_now()
    cur = conn.execute(
        """
        INSERT INTO import_batches (
            filename, sheet_name, entity_type, duplicate_policy, total_rows,
            status, mapping_json, errors_json, created_at
        ) VALUES (?, ?, ?, ?, ?, 'completed', ?, '[]', ?)
        """,
        (filename, sheet_name, entity_type, duplicate_policy, len(rows), json.dumps(mapping), now),
    )
    batch_id = cur.lastrowid

    created = updated = skipped = failed = 0
    error_entries: list[dict[str, Any]] = []

    for item in preview["rows"]:
        if item["status"] == "ignored":
            skipped += 1
            continue
        if item["status"] == "error":
            failed += 1
            error_entries.append({
                "row_index": item["row_index"],
                "errors": item["errors"],
                "data": item["data"],
            })
            continue

        try:
            if entity_type == "contacts":
                action, _ = upsert_contact(conn, item["data"], policy=duplicate_policy, batch_id=batch_id)
            elif entity_type == "companies":
                action, _ = upsert_company(conn, item["data"], policy=duplicate_policy, batch_id=batch_id)
            else:
                action, _ = upsert_deal(conn, item["data"], policy=duplicate_policy, batch_id=batch_id)

            if action == "created":
                created += 1
            elif action == "updated":
                updated += 1
            else:
                skipped += 1
        except Exception as exc:
            failed += 1
            error_entries.append({
                "row_index": item["row_index"],
                "errors": [str(exc)],
                "data": item["data"],
            })

    final_status = "completed" if failed == 0 else ("completed_with_errors" if (created + updated + skipped) > 0 else "failed")
    conn.execute(
        """
        UPDATE import_batches
        SET created_count = ?, updated_count = ?, skipped_count = ?, failed_count = ?,
            status = ?, errors_json = ?
        WHERE id = ?
        """,
        (created, updated, skipped, failed, final_status, json.dumps(error_entries), batch_id),
    )

    batch_row = conn.execute("SELECT * FROM import_batches WHERE id = ?", (batch_id,)).fetchone()
    batch = serialize_batch(batch_row)
    # Fire auto-push webhooks asynchronously/safely (never rolls back import on remote timeout)
    batch["webhook_deliveries"] = push_import_event(conn, batch)
    return batch


def rollback_import_batch(conn: sqlite3.Connection, batch_id: int) -> dict[str, Any]:
    batch = conn.execute("SELECT * FROM import_batches WHERE id = ?", (batch_id,)).fetchone()
    if not batch:
        raise KeyError(f"Import batch #{batch_id} not found")
    if batch["status"] == "rolled_back":
        return {"batch": serialize_batch(batch), "deleted": 0, "restored": 0, "already_rolled_back": True}

    items = conn.execute(
        "SELECT * FROM import_rollback_items WHERE batch_id = ? ORDER BY id DESC",
        (batch_id,),
    ).fetchall()

    deleted = 0
    restored = 0

    for item in items:
        table = item["table_name"]
        if table not in ("contacts", "companies", "deals"):
            continue
        rid = item["record_id"]
        if item["action"] == "created":
            cur = conn.execute(f"DELETE FROM {table} WHERE id = ?", (rid,))
            deleted += cur.rowcount
        elif item["action"] == "updated" and item["previous_json"]:
            prev = json_loads_safe(item["previous_json"], None)
            if not prev:
                continue
            cols = [k for k in prev.keys() if k != "id"]
            exists = conn.execute(f"SELECT id FROM {table} WHERE id = ?", (rid,)).fetchone()
            if exists:
                set_sql = ", ".join(f"{c} = ?" for c in cols)
                vals = [prev[c] for c in cols] + [rid]
                conn.execute(f"UPDATE {table} SET {set_sql} WHERE id = ?", vals)
                restored += 1

    now = utc_now()
    conn.execute(
        "UPDATE import_batches SET status = 'rolled_back', rolled_back_at = ? WHERE id = ?",
        (now, batch_id),
    )
    updated_batch = conn.execute("SELECT * FROM import_batches WHERE id = ?", (batch_id,)).fetchone()
    return {"batch": serialize_batch(updated_batch), "deleted": deleted, "restored": restored, "already_rolled_back": False}


def build_error_csv(batch: dict[str, Any]) -> str:
    errors = batch.get("errors", [])
    buf = io.StringIO()
    if not errors:
        return "row_index,error\n"
    data_keys: list[str] = []
    for e in errors:
        for k in (e.get("data") or {}).keys():
            if k not in data_keys:
                data_keys.append(k)
    fieldnames = ["row_index", "errors"] + data_keys
    writer = csv.DictWriter(buf, fieldnames=fieldnames)
    writer.writeheader()
    for e in errors:
        row = {"row_index": e.get("row_index"), "errors": "; ".join(e.get("errors") or [])}
        for k in data_keys:
            row[k] = (e.get("data") or {}).get(k, "")
        writer.writerow(row)
    return buf.getvalue()


def serialize_batch(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "filename": row["filename"],
        "sheet_name": row["sheet_name"],
        "entity_type": row["entity_type"],
        "duplicate_policy": row["duplicate_policy"],
        "total_rows": row["total_rows"],
        "created_count": row["created_count"],
        "updated_count": row["updated_count"],
        "skipped_count": row["skipped_count"],
        "failed_count": row["failed_count"],
        "status": row["status"],
        "mapping": json_loads_safe(row["mapping_json"], {}),
        "errors": json_loads_safe(row["errors_json"], []),
        "created_at": row["created_at"],
        "rolled_back_at": row["rolled_back_at"],
    }
