"""
migration_store.py
NEW FILE.

The existing pipeline (main.run_pipeline) is synchronous and stateless: you
give it an XML path, it hands back a summary dict, and nothing is kept
around afterward. That's fine for /migrate (upload + run in one call), but
the frontend's Upload -> Run Migration -> Summary -> Semantic Model ->
Report Authoring -> Export flow is spread across separate HTTP calls made
minutes apart, each needing to look the same migration back up by id.

This module is that missing piece: a simple, file-backed store keyed by a
short migration_id. Each migration gets its own folder under migrations/:

    migrations/<migration_id>/
        <original file name>.xml     <- uploaded source
        meta.json                    <- status, timestamps, report layout
                                         override from the frontend canvas,
                                         export history
        output/
            migration_summary.json   <- written by main.run_pipeline() as-is
            measures.dax
            power_query_columns.m

No database required for a POC; swap this for a real DB-backed store later
by keeping the same function signatures.
"""
import json
import os
import shutil
import uuid
from datetime import datetime, timezone
from typing import Optional

STORE_ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "migrations")
os.makedirs(STORE_ROOT, exist_ok=True)


def _dir(migration_id: str) -> str:
    return os.path.join(STORE_ROOT, migration_id)


def _meta_path(migration_id: str) -> str:
    return os.path.join(_dir(migration_id), "meta.json")


def _read_meta(migration_id: str) -> dict:
    path = _meta_path(migration_id)
    if not os.path.exists(path):
        raise KeyError(migration_id)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _write_meta(migration_id: str, meta: dict) -> None:
    with open(_meta_path(migration_id), "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)


def exists(migration_id: str) -> bool:
    return os.path.exists(_meta_path(migration_id))


def create_migration(file_name: str) -> str:
    """Registers a new migration and returns its id. Call this from /upload."""
    migration_id = uuid.uuid4().hex[:12]
    os.makedirs(_dir(migration_id), exist_ok=True)
    meta = {
        "migration_id": migration_id,
        "file_name": file_name,
        "uploaded_at": datetime.now(timezone.utc).isoformat(),
        "status": "uploaded",  # uploaded -> running -> complete|failed
        "report_layout_override": None,  # set by POST /generate-report
        "exports": [],  # set by POST /export
    }
    _write_meta(migration_id, meta)
    return migration_id


def xml_path(migration_id: str) -> str:
    meta = _read_meta(migration_id)
    return os.path.join(_dir(migration_id), meta["file_name"])


def output_dir(migration_id: str) -> str:
    return os.path.join(_dir(migration_id), "output")


def get_meta(migration_id: str) -> dict:
    return _read_meta(migration_id)


def set_status(migration_id: str, status: str) -> None:
    meta = _read_meta(migration_id)
    meta["status"] = status
    _write_meta(migration_id, meta)


def get_summary(migration_id: str) -> Optional[dict]:
    """Returns the raw migration_summary.json written by main.run_pipeline(),
    or None if /run-migration hasn't been called for this id yet."""
    path = os.path.join(output_dir(migration_id), "migration_summary.json")
    if not os.path.exists(path):
        return None
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def set_report_layout_override(migration_id: str, report: dict) -> None:
    """Stores the report layout the frontend's canvas produced (POST
    /generate-report). See the note in api.py's /generate-report handler
    about what does -- and doesn't -- happen with this yet."""
    meta = _read_meta(migration_id)
    meta["report_layout_override"] = report
    _write_meta(migration_id, meta)


def get_report_layout_override(migration_id: str) -> Optional[dict]:
    return _read_meta(migration_id).get("report_layout_override")


def add_export_record(migration_id: str, record: dict) -> None:
    meta = _read_meta(migration_id)
    meta.setdefault("exports", []).append(record)
    _write_meta(migration_id, meta)


def set_powerbi_deployment(migration_id: str, deployment: dict) -> None:
    """Persists {workspace_id, semantic_model_id, report_id, embed_mode, ...}
    for this migration so later calls (refresh-token, re-open, export) look
    it up by migration_id instead of relying on a single global
    POWERBI_DATASET_ID / a session cookie that only the browser that
    triggered the deploy has access to."""
    meta = _read_meta(migration_id)
    meta["powerbi_deployment"] = deployment
    _write_meta(migration_id, meta)


def get_powerbi_deployment(migration_id: str) -> Optional[dict]:
    try:
        return _read_meta(migration_id).get("powerbi_deployment")
    except KeyError:
        return None


def list_migrations() -> list:
    """Bonus, not required by the current frontend (which tracks 'recent
    migrations' client-side in localStorage since no list endpoint existed).
    Wire this up as GET /migrations if you want that list server-backed
    and shared across devices/users instead."""
    out = []
    if not os.path.exists(STORE_ROOT):
        return out
    for migration_id in os.listdir(STORE_ROOT):
        try:
            out.append(_read_meta(migration_id))
        except (KeyError, json.JSONDecodeError, FileNotFoundError):
            continue
    out.sort(key=lambda m: m.get("uploaded_at", ""), reverse=True)
    return out


def delete_migration(migration_id: str) -> None:
    path = _dir(migration_id)
    if os.path.exists(path):
        shutil.rmtree(path)