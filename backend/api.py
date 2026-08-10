"""
api.py
UPDATED FILE -- every original endpoint (/health, /migrate, /cognos/*,
/semantic-model/upload-sample-data, /semantic-model/status,
/semantic-model/deploy) is unchanged below. Everything under the
"=== NEW: frontend-contract endpoints ===" banner is new.

Why these were added: the "Migration Console" frontend was built against a
9-endpoint contract (upload -> run-migration -> migration-summary /
semantic-model / visuals / report-layout -> generate-report -> export ->
download) that assumes each migration is identified by an id and can be
looked up again later across separate HTTP calls. The original API instead
did everything for a report in one synchronous /migrate call with no id and
nothing persisted afterward. migration_store.py adds that missing
persistence; response_shapers.py adapts the pipeline's internal JSON shape
to what the frontend expects. See both files' docstrings for details, and
BACKEND_INTEGRATION_GAPS.md for the full list of what's still open.

Run:
    pip install -r requirements.txt
    uvicorn api:app --reload

Then open:  http://127.0.0.1:8000/docs   <- Swagger UI
"""
import os
import json
import re
import shutil
import tempfile
from datetime import datetime, timezone

import pandas
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware

from fastapi.responses import JSONResponse, FileResponse
from pydantic import BaseModel

from main import run_pipeline
from cognos_connector import CognosClient, CognosConnectionError
from semantic_model_registry import (
    load_master_model, save_master_model, merge_report_into_master, master_model_to_flat_tables
)
from build_semantic_model import build_semantic_model
from fabric_deployer import FabricClient, FabricDeploymentError
from infer_column_types import infer_types
from tmdl_generator import generate_pbip_project
from report_generator import generate_report_project
from powerbi_router import auth_router as powerbi_auth_router, powerbi_router

import migration_store
import response_shapers

app = FastAPI(
    title="Cognos to Power BI Migration Engine (POC)",
    description=(
        "Hybrid rule-based + Azure OpenAI fallback engine for converting "
        "Cognos report XML into Power BI DAX measures, Power Query columns, "
        "and ONE universal semantic model shared across every migrated report."
    ),
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)

# Session cookie fallback for the Power BI delegated-OAuth flow (see
# powerbi_router.py). The frontend primarily uses localStorage + a Bearer
# header, but some browsers' third-party cookie policy blocks that in
# embedded/cross-site contexts, so this is kept as a backup.
app.add_middleware(
    SessionMiddleware,
    secret_key=os.getenv("SESSION_SECRET", "change-this-secret-in-prod"),
    session_cookie="pbi_session",
    same_site="lax",
    https_only=False,
    max_age=3600,
)

app.include_router(powerbi_auth_router)
app.include_router(powerbi_router)

EXPORTS_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "exports")
os.makedirs(EXPORTS_DIR, exist_ok=True)


def _merge_into_universal_model(summary: dict) -> dict:
    """Shared by every migrate endpoint: merges this report's tables into
    the ONE persistent semantic model registry instead of leaving each
    report's model isolated. Returns merge metadata to include in the
    API response."""
    master = load_master_model()
    master, conflicts = merge_report_into_master(master, summary)
    save_master_model(master)
    return {
        "universal_model_conflicts": conflicts,
        "universal_model_reports_merged_so_far": master["reports_merged"],
    }


def _safe_project_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_\-]", "_", name) or "MigratedProject"


@app.get("/health", summary="Health check")
def health():
    """Simple liveness check -- confirms the API is up before you upload anything.
    Extended with blob_storage/power_bi keys so the frontend's Settings/
    Dashboard status panel has something to show."""
    blob_configured = os.path.exists(os.path.join(os.path.dirname(os.path.abspath(__file__)), "blob_config.json"))
    fabric_configured = bool(os.environ.get("FABRIC_CLIENT_ID"))
    powerbi_oauth_configured = bool(
        os.environ.get("AZURE_TENANT_ID") and os.environ.get("AZURE_CLIENT_ID") and os.environ.get("AZURE_CLIENT_SECRET")
    )
    return {
        "status": "ok",
        "azure_openai_configured": bool(os.environ.get("AZURE_OPENAI_API_KEY")),
        "cognos_configured": bool(os.environ.get("COGNOS_BASE_URL")),
        "fabric_configured": fabric_configured,
        "blob_storage": "connected" if blob_configured else "disconnected",
        "power_bi": "connected" if powerbi_oauth_configured else "disconnected",
        "power_bi_template_configured": bool(os.environ.get("TEMPLATE_REPORT_ID") and os.environ.get("POWERBI_WORKSPACE_ID")),
        "version": app.version,
    }


@app.post(
    "/migrate",
    summary="Migrate a single Cognos report XML file (single-call flow)",
    description="Upload a Cognos report .xml export. Runs the full pipeline "
                 "AND merges the result into the one universal semantic "
                 "model registry (master_semantic_model.json). Kept for "
                 "backwards compatibility / scripting -- the frontend uses "
                 "the separate /upload + /run-migration endpoints below "
                 "instead so it can show progress and let you come back to "
                 "a migration later.",
)
async def migrate_report(file: UploadFile = File(..., description="Cognos report .xml file")):
    if not file.filename.lower().endswith(".xml"):
        raise HTTPException(status_code=400, detail="Please upload a .xml file")

    with tempfile.TemporaryDirectory() as tmp_dir:
        xml_path = os.path.join(tmp_dir, file.filename)
        with open(xml_path, "wb") as f:
            shutil.copyfileobj(file.file, f)

        output_dir = os.path.join(tmp_dir, "output")
        try:
            summary = run_pipeline(xml_path, output_dir=output_dir)
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to process report: {e}")

        dax_content = open(os.path.join(output_dir, "measures.dax")).read()
        pq_content = open(os.path.join(output_dir, "power_query_columns.m")).read()

    merge_info = _merge_into_universal_model(summary)
    return JSONResponse({
        "summary": summary,
        "generated_dax": dax_content,
        "generated_power_query": pq_content,
        **merge_info,
    })


@app.get(
    "/cognos/browse",
    summary="Browse Cognos content (test the connection)",
    description="Lists items at the root of your Cognos content store, or "
                 "inside a specific folder if folder_id is given.",
)
def browse_cognos(folder_id: str = None):
    try:
        client = CognosClient()
        client.login()
        items = client.browse_folder(folder_id)
        client.logout()
        return items
    except CognosConnectionError as e:
        raise HTTPException(status_code=502, detail=str(e))


@app.post(
    "/cognos/migrate/{report_id}",
    summary="Fetch a report directly from Cognos and migrate it",
    description="Given a Cognos report content id (from /cognos/browse), "
                 "fetches its XML directly from Cognos, migrates it, and "
                 "merges it into the universal semantic model registry.",
)
def migrate_from_cognos(report_id: str):
    try:
        client = CognosClient()
        client.login()
        xml_content = client.get_report_specification(report_id)
        client.logout()
    except CognosConnectionError as e:
        raise HTTPException(status_code=502, detail=str(e))

    with tempfile.TemporaryDirectory() as tmp_dir:
        xml_path = os.path.join(tmp_dir, f"{report_id}.xml")
        with open(xml_path, "w", encoding="utf-8") as f:
            f.write(xml_content)

        output_dir = os.path.join(tmp_dir, "output")
        try:
            summary = run_pipeline(xml_path, output_dir=output_dir)
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Failed to process report: {e}")

        dax_content = open(os.path.join(output_dir, "measures.dax")).read()
        pq_content = open(os.path.join(output_dir, "power_query_columns.m")).read()

    merge_info = _merge_into_universal_model(summary)
    return JSONResponse({
        "summary": summary,
        "generated_dax": dax_content,
        "generated_power_query": pq_content,
        **merge_info,
    })


@app.post(
    "/semantic-model/upload-sample-data",
    summary="Upload real data (CSV/Excel) to infer correct column types",
    description="Upload a sample of your real data (the same shape as what "
                 "will eventually be in Blob Storage). Infers real Power BI "
                 "data types (int64/double/dateTime/string) per column name "
                 "and saves column_type_hints.json, which build_semantic_model.py "
                 "automatically picks up on the next deploy. Fixes a real bug: "
                 "without this, numeric columns default to 'string' and any "
                 "measure summing them fails in Power BI.",
)
async def upload_sample_data(file: UploadFile = File(..., description="A .csv or .xlsx file with real column names/values")):
    if not file.filename.lower().endswith((".csv", ".xlsx", ".xls")):
        raise HTTPException(status_code=400, detail="Please upload a .csv or .xlsx file")

    with tempfile.TemporaryDirectory() as tmp_dir:
        data_path = os.path.join(tmp_dir, file.filename)
        with open(data_path, "wb") as f:
            shutil.copyfileobj(file.file, f)
        try:
            hints = infer_types(data_path)
        except Exception as e:
            raise HTTPException(status_code=422, detail=f"Could not infer types: {e}")

    hints_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "column_type_hints.json")
    with open(hints_path, "w") as f:
        json.dump(hints, f, indent=2)

    return {"column_type_hints": hints, "saved_to": "column_type_hints.json"}


@app.get(
    "/semantic-model/status",
    summary="See what's currently in the universal semantic model",
    description="Shows every table/column/measure merged so far, and which "
                 "reports contributed to it -- without deploying anything.",
)
def semantic_model_status():
    master = load_master_model()
    return {
        "reports_merged": master["reports_merged"],
        "tables": master_model_to_flat_tables(master),
    }


@app.post(
    "/semantic-model/deploy",
    summary="Deploy the universal semantic model to Fabric",
    description="Builds the .bim from everything merged so far and "
                 "creates/updates the ONE shared semantic model in your "
                 "Fabric workspace via the Fabric REST API (OAuth service "
                 "principal auth). Requires FABRIC_* vars in .env -- run "
                 "test_fabric_connection.py first to verify connectivity.",
)
def deploy_semantic_model(model_display_name: str = None):
    display_name = model_display_name or os.environ.get("FABRIC_MODEL_NAME", "Sales_Universal_Model")

    master = load_master_model()
    if not master["reports_merged"]:
        raise HTTPException(status_code=400, detail="No reports merged yet -- run /migrate at least once first.")

    flat_tables = master_model_to_flat_tables(master)
    bim = build_semantic_model({"report_name": display_name, "semantic_model_tables": flat_tables})

    try:
        client = FabricClient()
        result = client.deploy_semantic_model(bim, display_name)
    except FabricDeploymentError as e:
        raise HTTPException(status_code=502, detail=str(e))

    return {
        "deployed_as": display_name,
        "action": result["action"],
        "reports_included": master["reports_merged"],
        "note": "Relationships and real data source connections still need "
                "to be added in Tabular Editor before this model is production-ready.",
    }


@app.post(
    "/report/deploy",
    summary="Deploy this migration's report -- WITH its real parsed visuals -- to Fabric",
    description="Fixes the 'blank report after deploy' gap: /powerbi/clone-and-preview-to-workspace "
                 "(powerbi_router.py) clones an empty template report and only binds data, so the "
                 "canvas is always empty and visuals must be built by hand. This endpoint instead "
                 "(1) deploys/reuses the universal semantic model via Fabric (same as "
                 "/semantic-model/deploy), then (2) runs report_generator.generate_report_project() "
                 "against THIS migration_id's parsed Cognos visuals to build a real PBIR report "
                 "definition, then (3) deploys that definition to Fabric bound to the semantic "
                 "model, via FabricClient.deploy_report(). Requires FABRIC_* vars in .env and a "
                 "Fabric-enabled workspace (not just Power BI Pro/PPU) -- Fabric capacity is what "
                 "makes the Items/reports REST API available.",
)
def deploy_report(migration_id: str, report_display_name: str = None):
    summary = _require_summary(migration_id)
    model_display_name = os.environ.get("FABRIC_MODEL_NAME", "Sales_Universal_Model")
    report_name = report_display_name or _safe_project_name(summary.get("report_name", "MigratedReport"))

    master = load_master_model()
    if not master["reports_merged"]:
        raise HTTPException(status_code=400, detail="No reports merged yet -- run /run-migration at least once first.")
    flat_tables = master_model_to_flat_tables(master)
    bim = build_semantic_model({"report_name": model_display_name, "semantic_model_tables": flat_tables})

    try:
        client = FabricClient()

        model_result = client.deploy_semantic_model(bim, model_display_name)
        semantic_model_id = model_result["semantic_model_id"]
        if not semantic_model_id:
            raise HTTPException(
                status_code=502,
                detail="Semantic model deployed but its id couldn't be resolved -- "
                       "check the Fabric workspace manually and retry.",
            )

        with tempfile.TemporaryDirectory() as tmp_dir:
            project_root = generate_report_project(summary, report_name, tmp_dir)
            report_folder = os.path.join(project_root, f"{report_name}.Report")
            report_result = client.deploy_report(report_folder, report_name, semantic_model_id)
    except FabricDeploymentError as e:
        raise HTTPException(status_code=502, detail=str(e))

    return {
        "migration_id": migration_id,
        "semantic_model": model_result,
        "report": report_result,
        "open_url": report_result.get("workspace_url"),
        "visuals_deployed": len(summary.get("visuals", []) or []),
    }


# =========================================================================
# === NEW: frontend-contract endpoints (Migration Console React app) ====
# =========================================================================

class RunMigrationRequest(BaseModel):
    migration_id: str


class GenerateReportRequest(BaseModel):
    migration_id: str
    report: dict


class ExportRequest(BaseModel):
    migration_id: str
    include_semantic_model: bool = True
    include_report: bool = True
    upload_to_blob: bool = False


def _require_migration(migration_id: str) -> dict:
    if not migration_store.exists(migration_id):
        raise HTTPException(status_code=404, detail=f"Unknown migration_id '{migration_id}'")
    return migration_store.get_meta(migration_id)


def _require_summary(migration_id: str) -> dict:
    summary = migration_store.get_summary(migration_id)
    if summary is None:
        raise HTTPException(status_code=409, detail="This migration hasn't been run yet -- call POST /run-migration first")
    return summary


@app.post(
    "/upload",
    summary="[Frontend] Upload a Cognos XML report and register a migration_id",
    description="Stores the file and returns a migration_id without running "
                 "the pipeline yet -- call POST /run-migration next. This is "
                 "the same file /migrate accepts, just split into two steps "
                 "so the frontend can show a distinct upload step and let "
                 "you return to this migration later via its id.",
)
async def upload_report(file: UploadFile = File(..., description="Cognos report .xml file")):
    if not file.filename.lower().endswith(".xml"):
        raise HTTPException(status_code=400, detail="Please upload a .xml file")

    migration_id = migration_store.create_migration(file.filename)
    dest_path = migration_store.xml_path(migration_id)
    with open(dest_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    meta = migration_store.get_meta(migration_id)
    return {
        "migration_id": migration_id,
        "file_name": file.filename,
        "uploaded_at": meta["uploaded_at"],
    }


@app.post(
    "/run-migration",
    summary="[Frontend] Run the pipeline for a previously uploaded report",
    description="Parses, scores complexity, rule-maps, AI-maps, and builds "
                 "the semantic model for the report registered under "
                 "migration_id (from POST /upload). Also merges into the "
                 "universal semantic model registry, same as /migrate.",
)
def run_migration(payload: RunMigrationRequest):
    meta = _require_migration(payload.migration_id)
    xml_path = migration_store.xml_path(payload.migration_id)
    out_dir = migration_store.output_dir(payload.migration_id)

    migration_store.set_status(payload.migration_id, "running")
    try:
        summary = run_pipeline(xml_path, output_dir=out_dir)
    except Exception as e:
        migration_store.set_status(payload.migration_id, "failed")
        raise HTTPException(status_code=422, detail=f"Failed to process report: {e}")

    migration_store.set_status(payload.migration_id, "complete")
    merge_info = _merge_into_universal_model(summary)
    return {
        "migration_id": payload.migration_id,
        "status": "complete",
        "message": "Migration completed",
        **merge_info,
    }


@app.get(
    "/migration-summary",
    summary="[Frontend] Get the shaped migration summary for a migration_id",
)
def get_migration_summary(migration_id: str):
    meta = _require_migration(migration_id)
    summary = _require_summary(migration_id)
    return response_shapers.shape_migration_summary(migration_id, meta, summary)


@app.get(
    "/semantic-model",
    summary="[Frontend] Get the generated semantic model for a migration_id",
)
def get_semantic_model(migration_id: str):
    _require_migration(migration_id)
    summary = _require_summary(migration_id)
    return response_shapers.shape_semantic_model(summary)


@app.get(
    "/visuals",
    summary="[Frontend] Get the parsed Cognos visuals for a migration_id",
)
def get_visuals(migration_id: str):
    _require_migration(migration_id)
    summary = _require_summary(migration_id)
    return response_shapers.shape_visuals(summary)


@app.get(
    "/report-layout",
    summary="[Frontend] Get the report layout for a migration_id",
    description="Returns a previously saved canvas layout (from POST "
                 "/generate-report) if one exists; otherwise a best-effort "
                 "layout derived from the parsed visuals. See "
                 "response_shapers.py's docstring for the page-attribution "
                 "limitation.",
)
def get_report_layout(migration_id: str):
    _require_migration(migration_id)
    override = migration_store.get_report_layout_override(migration_id)
    if override is not None:
        return override
    summary = _require_summary(migration_id)
    return response_shapers.shape_report_layout(summary)


@app.post(
    "/generate-report",
    summary="[Frontend] Save the report layout designed in the frontend canvas",
    description="IMPORTANT -- READ BEFORE RELYING ON THIS: this endpoint "
                 "currently just PERSISTS the frontend canvas's JSON so "
                 "GET /report-layout can return it later. It does NOT yet "
                 "feed that layout into report_generator.py's PBIR "
                 "generation -- report_generator.py still builds pages/"
                 "visuals purely from the Cognos-parsed visuals/layout in "
                 "migration_summary.json (see POST /export). Wiring the "
                 "saved canvas JSON into report_generator.generate_report_project "
                 "so hand-arranged visuals actually end up in the exported "
                 ".pbip is the next piece of work -- see "
                 "BACKEND_INTEGRATION_GAPS.md.",
)
def generate_report(payload: GenerateReportRequest):
    _require_migration(payload.migration_id)
    migration_store.set_report_layout_override(payload.migration_id, payload.report)
    return {"migration_id": payload.migration_id, "status": "complete"}


@app.post(
    "/export",
    summary="[Frontend] Generate the PBIP project (TMDL + PBIR) and zip it",
    description="Calls tmdl_generator.generate_pbip_project() and/or "
                 "report_generator.generate_report_project() depending on "
                 "the flags, zips the resulting .pbip folder, and saves it "
                 "under exports/ for GET /download/{filename}. "
                 "upload_to_blob is accepted but not yet wired -- see "
                 "BACKEND_INTEGRATION_GAPS.md.",
)
def export_project(payload: ExportRequest):
    _require_migration(payload.migration_id)
    summary = _require_summary(payload.migration_id)

    if not payload.include_semantic_model and not payload.include_report:
        raise HTTPException(status_code=400, detail="Select at least one of include_semantic_model or include_report")

    project_name = _safe_project_name(summary.get("report_name", "MigratedProject"))

    with tempfile.TemporaryDirectory() as tmp_dir:
        if payload.include_semantic_model:
            generate_pbip_project(summary, project_name, tmp_dir)
        if payload.include_report:
            generate_report_project(summary, project_name, tmp_dir)

        zip_name = f"{payload.migration_id}_{project_name}.zip"
        zip_base_path = os.path.join(EXPORTS_DIR, zip_name[:-4])
        shutil.make_archive(zip_base_path, "zip", tmp_dir)

    zip_path = zip_base_path + ".zip"
    size_bytes = os.path.getsize(zip_path)

    blob_url = None
    if payload.upload_to_blob:
        # blob_storage.py in this codebase is READ-only today -- it
        # resolves each table's *source* CSV URL for TMDL partitions. It
        # has no method to upload a finished export .zip anywhere. Add an
        # upload_export() method there (or a new module) and call it here
        # once you have one; until then this flag is a no-op.
        pass

    record = {
        "file_name": zip_name,
        "size_bytes": size_bytes,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "blob_url": blob_url,
    }
    migration_store.add_export_record(payload.migration_id, record)

    return {
        "migration_id": payload.migration_id,
        "file_name": zip_name,
        "download_url": f"/download/{zip_name}",
        "size_bytes": size_bytes,
        "blob_url": blob_url,
    }


@app.get(
    "/download/{filename}",
    summary="[Frontend] Download a previously generated export",
)
def download_export(filename: str):
    safe_name = os.path.basename(filename)  # prevent path traversal
    path = os.path.join(EXPORTS_DIR, safe_name)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Export not found")
    return FileResponse(path, filename=safe_name, media_type="application/zip")


@app.get(
    "/migrations",
    summary="[Bonus, optional] List every migration this backend has tracked",
    description="Not called by the current frontend, which tracks 'recent "
                 "migrations' client-side in localStorage since this "
                 "endpoint didn't exist yet. Point MigrationContext at this "
                 "instead if you want that list server-backed and shared "
                 "across devices/users.",
)
def list_migrations():
    return migration_store.list_migrations()


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("api:app", host="127.0.0.1", port=8000, reload=True)