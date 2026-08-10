"""
powerbi_router.py
Deploy flow: clone the blank TEMPLATE_REPORT_ID into the target workspace,
bind it to a push dataset built with the REAL schema of the CSV(s) in
blob_config.json, and push the REAL rows into it (see
build_dynamic_dataset_schema / push_real_table_data below). The old
approach -- a hardcoded fact_generic/fact_visual_points schema filled with
placeholder numbers computed from visual field counts -- is gone. The
deployed dataset now has the same tables/columns as your actual CSV
(Fact_SalesData -> Category, Region, TotalRevenue, ...), so users build
visuals in the embedded Power BI editor against real fields directly,
same as in Power BI Desktop.

AUTH MODEL (delegated user OAuth, same as the reference project):
  1. GET  /auth/login     -> returns a Microsoft login URL (MSAL auth code flow)
  2. User signs in on login.microsoftonline.com, Microsoft redirects to
     GET /auth/callback?code=...
  3. We exchange the code for a delegated access_token (scope:
     https://analysis.windows.net/powerbi/api/.default) and redirect the
     browser to FRONTEND_URL/auth/success?access_token=...&user_email=...
  4. The frontend's AuthSuccessPage stores the token in localStorage
     ("pbi_access_token") and sends it back as `Authorization: Bearer ...`
     on every /powerbi/* call. We ALSO stash it in the server-side session
     cookie as a fallback for browsers that allow third-party cookies --
     whichever is present is used (_get_delegated_token below).

Required .env vars (see .env.example):
  AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, REDIRECT_URI,
  FRONTEND_URL, SESSION_SECRET, POWERBI_WORKSPACE_ID, POWERBI_DATASET_ID,
  TEMPLATE_REPORT_ID, SP_OBJECT_ID (optional)
  FACT_TABLE_NAME is no longer read here -- table names now come straight
  from blob_config.json (see blob_data_reader.list_tables()).
"""
import os
import time
from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import msal
import requests
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import RedirectResponse
from pydantic import BaseModel

import migration_store
import blob_data_reader
import pandas as pd
from power_query_generator import DEFAULT_DATE_SOURCE_COLUMN
from fabric_deployer import FabricClient, FabricDeploymentError
from tmdl_generator import generate_pbip_project
from report_generator import generate_report_project

# ─────────────────────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────────────────────
AZURE_TENANT_ID      = os.getenv("AZURE_TENANT_ID")
AZURE_CLIENT_ID      = os.getenv("AZURE_CLIENT_ID")
AZURE_CLIENT_SECRET  = os.getenv("AZURE_CLIENT_SECRET")
REDIRECT_URI         = os.getenv("REDIRECT_URI")  # e.g. http://localhost:8000/auth/callback
FRONTEND_URL         = os.getenv("FRONTEND_URL", "http://localhost:5173")

POWERBI_WORKSPACE_ID = os.getenv("POWERBI_WORKSPACE_ID")  # staging workspace that owns the template report
POWERBI_DATASET_ID   = os.getenv("POWERBI_DATASET_ID")
TEMPLATE_REPORT_ID   = os.getenv("TEMPLATE_REPORT_ID")     # blank Power BI report cloned per deploy
SP_OBJECT_ID         = os.getenv("SP_OBJECT_ID")           # service principal's AAD object id (Admin add to target workspace)

FABRIC_WORKSPACE_ID  = os.getenv("FABRIC_WORKSPACE_ID")   # usually the SAME workspace GUID as POWERBI_WORKSPACE_ID

POWERBI_API   = "https://api.powerbi.com/v1.0/myorg"
POWERBI_SCOPE = ["https://analysis.windows.net/powerbi/api/.default"]
AUTHORITY     = f"https://login.microsoftonline.com/{AZURE_TENANT_ID}" if AZURE_TENANT_ID else None

_msal_app: Optional[msal.ConfidentialClientApplication] = None


def _msal() -> msal.ConfidentialClientApplication:
    """Lazy-build the MSAL app so importing this module doesn't crash before
    .env is configured -- only /auth/login and /auth/callback need it."""
    global _msal_app
    if _msal_app is None:
        if not (AZURE_TENANT_ID and AZURE_CLIENT_ID and AZURE_CLIENT_SECRET):
            raise HTTPException(
                status_code=500,
                detail="AZURE_TENANT_ID / AZURE_CLIENT_ID / AZURE_CLIENT_SECRET are not set in .env",
            )
        _msal_app = msal.ConfidentialClientApplication(
            client_id=AZURE_CLIENT_ID,
            authority=AUTHORITY,
            client_credential=AZURE_CLIENT_SECRET,
        )
    return _msal_app


# ─────────────────────────────────────────────────────────────
# PUSH-DATASET SCHEMA -- built from the REAL CSV(s) in Blob
# ─────────────────────────────────────────────────────────────
PUSH_TYPE_FROM_TMDL = {
    "string": "String",
    "int64": "Int64",
    "int32": "Int64",
    "double": "Double",
    "decimal": "Double",
    "boolean": "Bool",
    "bool": "Bool",
    "datetime": "DateTime",
    "date": "DateTime",
}


def build_dynamic_dataset_schema(report_name: str, migration_id: Optional[str] = None) -> dict:
    """Builds the push-dataset schema for THIS migration.

    Preferred path (per-migration dynamic model, matches the target
    architecture): if migration_id is given and that migration already ran
    the pipeline, pull its real tables/columns/measures straight from
    migration_summary.json (semantic_model_tables, produced by
    build_semantic_model.py from the actual Cognos XML) -- so migration A's
    Fact_SalesData and migration B's Fact_Inventory each get their own
    correct schema instead of both being forced through one global config.

    Fallback path (unchanged, used when no migration_id is passed or that
    migration has no summary yet): the old behavior, reading whatever
    table(s) are configured in blob_config.json. Kept so today's test flow
    keeps working without requiring every caller to pass migration_id.
    """
    tables: List[dict] = []

    summary = None
    if migration_id:
        try:
            summary = migration_store.get_summary(migration_id)
        except Exception:
            summary = None

    if summary and summary.get("semantic_model_tables"):
        for table_name, table_data in summary["semantic_model_tables"].items():
            columns = []
            for col in table_data.get("columns", []):
                # Some upstream producers emit "dataType" (TMDL-style),
                # others emit "data_type" (snake_case) -- accept either
                # instead of silently falling back to "string" and turning
                # every numeric column (Revenue, Cost, Quantity, Profit,
                # ...) into a String column in the push dataset, which is
                # what was happening before this fallback was added.
                tmdl_type = (
                    col.get("dataType")
                    or col.get("data_type")
                    or "string"
                ).lower()
                columns.append({
                    "name": col["name"],
                    "dataType": PUSH_TYPE_FROM_TMDL.get(tmdl_type, "String"),
                })

            column_names = {c["name"] for c in columns}

            measures = []
            for measure in table_data.get("measures", []):
                measure_name = measure.get("name")
                dax = measure.get("dax") or measure.get("expression")

                if not measure_name or not dax:
                    # No name/expression to push -- Power BI's push-dataset
                    # table measures require both, so skip rather than send
                    # a malformed measure definition.
                    continue

                # IMPORTANT: Power BI rejects a table definition where a
                # measure has the same name as an existing column ("The
                # 'X' measure cannot be created because a column with the
                # same name already exists.") -- a 400 on the table
                # create/update PUT. Since every numeric field here
                # (Revenue, Cost, Profit, Quantity, ...) already exists as
                # a plain column above, defining a same-named measure too
                # is what was causing sync_dataset_schema's PUT to 400
                # (logged, but swallowed -- the endpoint still returned 200
                # because the code continues past a failed sync and pushes
                # rows anyway). Skip the duplicate measure; the frontend
                # aggregates the column client-side via a #columnAggr
                # target instead (see reportAuthoringSdk.ts).
                if measure_name in column_names:
                    print(
                        f"[powerbi_router] Skipping measure '{measure_name}' in table "
                        f"'{table_name}' because a column with the same name already "
                        f"exists -- Power BI doesn't allow both.",
                        flush=True,
                    )
                    continue

                measures.append({
                    "name": measure_name,
                    "expression": dax,
                    "isHidden": False,
                })

            if not columns:
                print(f"[powerbi_router] Migration {migration_id} table '{table_name}' has no columns -- skipping.", flush=True)
                continue

            table_entry: Dict[str, Any] = {"name": table_name, "columns": columns}
            if measures:
                table_entry["measures"] = measures
            tables.append(table_entry)

        if tables:
            print(f"[powerbi_router] Built push-dataset schema from migration {migration_id}'s own parsed "
                  f"Cognos structure: {[t['name'] for t in tables]}", flush=True)
            return {"name": report_name, "defaultMode": "Push", "tables": tables}
        print(f"[powerbi_router] Migration {migration_id} summary had no usable tables -- "
              f"falling back to blob_config.json.", flush=True)

    # Fallback: global blob_config.json (today's test path)
    for table_name in blob_data_reader.list_tables():
        columns = blob_data_reader.infer_powerbi_schema(table_name)
        if not columns:
            print(f"[powerbi_router] Skipping '{table_name}' -- couldn't load/infer its schema from Blob.", flush=True)
            continue
        tables.append({"name": table_name, "columns": columns})

    if not tables:
        raise RuntimeError(
            "No real tables could be built -- neither from migration_id's parsed Cognos "
            "structure nor from blob_config.json (check that the blob URL(s) are reachable "
            "and haven't expired (SAS token))."
        )

    return {"name": report_name, "defaultMode": "Push", "tables": tables}


# Pandas equivalents of power_query_generator.DATE_DERIVATION_RULES -- same
# source-column-name -> derivation mapping, just computed with pandas
# instead of emitted as M code, since this path pushes real rows straight
# into a push dataset rather than generating a .pbip's Power Query steps.
# Keep these two rule tables in sync if a new derived attribute is added.
PANDAS_DATE_DERIVATION_RULES = {
    "Year_": lambda s: s.dt.year,
    "Month_": lambda s: s.dt.month,
    "Quarter_": lambda s: s.dt.quarter,
    "Week_": lambda s: s.dt.isocalendar().week.astype("Int64"),
    "MonthName_": lambda s: s.dt.month_name(),
    "DayName_": lambda s: s.dt.day_name(),
}


def _derive_missing_date_columns(df: "pd.DataFrame", migration_id: Optional[str], table_name: str) -> "pd.DataFrame":
    """Computes any semantic-model column whose source_column is a known
    derived date attribute (Year_, Month_, ...) but isn't a physical column
    in the raw CSV -- same rule table power_query_generator.py uses for the
    .pbip/M-query path, just evaluated with pandas here since this path
    pushes real rows directly.

    Without this, a column like 'Month' exists in the dataset's table
    definition (once sync_dataset_schema adds it) but every row's value for
    it is null, since neither the raw CSV nor a rename ever puts real data
    under that name -- the addDataField binding then works but the visual
    itself renders with an empty axis. Assumes the raw date column is named
    DEFAULT_DATE_SOURCE_COLUMN ('OrderDate') unless that's absent, in which
    case the derived column is skipped (logged) rather than guessed at.
    """
    if not migration_id:
        return df
    try:
        summary = migration_store.get_summary(migration_id)
    except Exception:
        return df
    if not summary:
        return df
    table_data = (summary.get("semantic_model_tables") or {}).get(table_name)
    if not table_data:
        return df

    date_col = DEFAULT_DATE_SOURCE_COLUMN if DEFAULT_DATE_SOURCE_COLUMN in df.columns else None

    result = df
    for col in table_data.get("columns", []):
        friendly = col.get("name")
        source = col.get("source_column")
        if not friendly or not source:
            continue
        if friendly in result.columns:
            continue  # already a real column (or already derived this pass)
        rule = PANDAS_DATE_DERIVATION_RULES.get(source)
        if not rule:
            continue
        if not date_col:
            print(f"[powerbi_router] '{table_name}': can't derive '{friendly}' (source_column={source!r}) -- "
                  f"no '{DEFAULT_DATE_SOURCE_COLUMN}' column found in the raw data to derive it from.", flush=True)
            continue
        try:
            parsed = pd.to_datetime(result[date_col], errors="coerce")
            if result is df:
                result = df.copy()
            result[friendly] = rule(parsed)
            print(f"[powerbi_router] '{table_name}': derived '{friendly}' from "
                  f"'{DEFAULT_DATE_SOURCE_COLUMN}' (source_column={source!r}).", flush=True)
        except Exception as e:
            print(f"[powerbi_router] '{table_name}': failed to derive '{friendly}' from "
                  f"'{DEFAULT_DATE_SOURCE_COLUMN}': {e}", flush=True)
    return result


def _build_rename_map(migration_id: Optional[str], table_name: str) -> Dict[str, str]:
    """Maps raw CSV column name -> friendly semantic-model column name for
    `table_name`, e.g. {'Month_': 'Month'}.

    build_dynamic_dataset_schema() creates the push-dataset TABLE using the
    friendly names from semantic_model_tables[table]['columns'][*]['name']
    (e.g. 'Month'). But push_real_table_data() pulls ROWS straight from the
    raw Blob CSV via blob_data_reader, which still has the original column
    name (col['source_column'], e.g. 'Month_') whenever the semantic-model
    build renamed it. Without this rename, a row dict keyed 'Month_' gets
    posted against a table that only has a 'Month' column -- Power BI's
    push API silently drops the unrecognized key, so the column exists but
    is always empty, and the Report Authoring SDK's addDataField() then
    fails with FailedToAddDataField for every role that field is tried
    against (verified against a live deploy: Category/CustomerSegment/
    Product, which needed no renaming, bound fine; Month, whose
    source_column is 'Month_', was rejected on every role every time).
    """
    if not migration_id:
        return {}
    try:
        summary = migration_store.get_summary(migration_id)
    except Exception:
        return {}
    if not summary:
        return {}
    table_data = (summary.get("semantic_model_tables") or {}).get(table_name)
    if not table_data:
        return {}
    rename_map: Dict[str, str] = {}
    for col in table_data.get("columns", []):
        source = col.get("source_column")
        friendly = col.get("name")
        if source and friendly and source != friendly:
            rename_map[source] = friendly
    return rename_map


def _expected_columns(migration_id: Optional[str], table_name: str) -> Optional[List[str]]:
    """Friendly column names build_dynamic_dataset_schema() actually declared
    for `table_name`, i.e. the exact set the live push-dataset table is
    supposed to have. Returns None when there's no per-migration summary to
    consult (falls back to blob_config.json's schema, which is just
    whatever raw columns the CSV has -- no filtering needed there since
    build_dynamic_dataset_schema's fallback path uses the same raw columns).
    """
    if not migration_id:
        return None
    try:
        summary = migration_store.get_summary(migration_id)
    except Exception:
        return None
    if not summary:
        return None
    table_data = (summary.get("semantic_model_tables") or {}).get(table_name)
    if not table_data:
        return None
    cols = [c["name"] for c in table_data.get("columns", []) if c.get("name")]
    return cols or None


def push_real_table_data(
    dataset_id: str,
    workspace_id: str,
    app_headers: Dict[str, str],
    migration_id: Optional[str] = None,
) -> Dict[str, int]:
    """Loads every table configured in blob_config.json and pushes its real
    rows into the matching table in the push dataset, chunked to stay under
    the Power BI push API's per-request row limit. Returns {table: row_count}
    so the caller can report what was actually pushed.

    migration_id, when given, is used to rename raw CSV columns to their
    friendly semantic-model names (see _build_rename_map) before pushing,
    so row keys line up with the columns build_dynamic_dataset_schema()
    actually created in the dataset.
    """
    CHUNK_SIZE = 5000
    pushed: Dict[str, int] = {}
    print(f"[powerbi_router] push_real_table_data starting for dataset={dataset_id}, migration_id={migration_id}", flush=True)
    for table_name in blob_data_reader.list_tables():
        df = blob_data_reader.get_dataframe(table_name)
        if df is None or df.empty:
            print(f"[powerbi_router] No data loaded for '{table_name}' -- skipping row push.", flush=True)
            continue
        rename_map = _build_rename_map(migration_id, table_name)
        print(f"[powerbi_router] '{table_name}' rename_map={rename_map}, df.columns={list(df.columns)}", flush=True)
        if rename_map:
            applicable = {k: v for k, v in rename_map.items() if k in df.columns}
            if applicable:
                print(f"[powerbi_router] Renaming columns for '{table_name}' to match deployed schema: {applicable}", flush=True)
                df = df.rename(columns=applicable)
        df = _derive_missing_date_columns(df, migration_id, table_name)

        # The declared push-dataset table only has the CURATED columns from
        # semantic_model_tables (e.g. 10 fields actually used in the Cognos
        # report), but the raw CSV/df at this point still has every physical
        # column (OrderID, OrderDate, Country, SalesRep, ... -- whatever the
        # source export contains). Pushing a row with a key the table wasn't
        # declared with 404s the WHOLE push with ItemNotFound on the first
        # unrecognized column Power BI happens to hit (verified live: after
        # Year/Month started binding correctly, the very next failure was
        # 'OrderID' -- a real CSV column that was simply never part of the
        # declared schema in the first place). Filter down to exactly what
        # was declared before converting to push rows.
        expected_cols = _expected_columns(migration_id, table_name)
        if expected_cols is not None:
            present = [c for c in expected_cols if c in df.columns]
            still_missing = [c for c in expected_cols if c not in df.columns]
            if still_missing:
                print(f"[powerbi_router] '{table_name}': schema expects {still_missing} but "
                      f"they're not in the data even after rename/derive -- those columns will "
                      f"be empty/absent in the pushed rows.", flush=True)
            extra = [c for c in df.columns if c not in expected_cols]
            if extra:
                print(f"[powerbi_router] '{table_name}': dropping {extra} before push -- not part "
                      f"of the declared table schema.", flush=True)
            df = df[present]

        rows = blob_data_reader.dataframe_to_push_rows(df)
        _clear_table(dataset_id, table_name, workspace_id, app_headers)
        total = 0
        for i in range(0, len(rows), CHUNK_SIZE):
            chunk = rows[i:i + CHUNK_SIZE]
            resp = requests.post(
                _table_rows_url(dataset_id, table_name, workspace_id),
                headers=app_headers, json={"rows": chunk}, timeout=60,
            )
            if resp.status_code not in (200, 202):
                raise RuntimeError(f"Failed to push rows to '{table_name}': {resp.status_code} - {resp.text}")
            total += len(chunk)
        pushed[table_name] = total
    return pushed


# ─────────────────────────────────────────────────────────────
# AUTH HELPERS
# ─────────────────────────────────────────────────────────────
def _get_delegated_token(request: Request) -> str:
    auth_header = request.headers.get("Authorization", "")
    if auth_header.startswith("Bearer "):
        token = auth_header[len("Bearer "):]
        if token:
            return token
    token = request.session.get("powerbi_access_token")
    if token:
        return token
    raise RuntimeError("User not authenticated -- call GET /auth/login first")


def _headers(request: Request) -> Dict[str, str]:
    return {
        "Authorization": f"Bearer {_get_delegated_token(request)}",
        "Content-Type": "application/json",
    }


def _get_app_token() -> str:
    """Client-credentials token for the service principal -- used for
    dataset/report operations the delegated user token may not have rights
    for (e.g. pushing rows), while the SP is added as Admin on the target
    workspace (see _ensure_sp_in_workspace)."""
    resp = requests.post(
        f"https://login.microsoftonline.com/{AZURE_TENANT_ID}/oauth2/v2.0/token",
        data={
            "grant_type": "client_credentials",
            "client_id": AZURE_CLIENT_ID,
            "client_secret": AZURE_CLIENT_SECRET,
            "scope": "https://analysis.windows.net/powerbi/api/.default",
        },
        timeout=30,
    )
    if resp.status_code != 200:
        raise RuntimeError(f"Failed to get app token: {resp.status_code} - {resp.text}")
    return resp.json()["access_token"]


def _ensure_sp_in_workspace(user_token: str, workspace_id: str, user_object_id: Optional[str] = None) -> bool:
    """Adds the service principal AND (if we have it) the signed-in delegated
    user to the target workspace. Previously only the SP was added, which is
    fine for app-owns-data GenerateToken calls, but the delegated-user
    accessLevel='Edit' GenerateToken call (t1 below) needs the ACTUAL signed-in
    user to have at least Member/Contributor rights on the workspace too --
    otherwise that call silently fails/403s and we fall through to the SP
    token without ever knowing why."""
    added_any = False
    headers = {"Authorization": f"Bearer {user_token}", "Content-Type": "application/json"}

    if SP_OBJECT_ID:
        sp_payload = {"identifier": SP_OBJECT_ID, "principalType": "App", "groupUserAccessRight": "Admin"}
        resp = requests.post(f"{POWERBI_API}/groups/{workspace_id}/users", headers=headers, json=sp_payload, timeout=30)
        added_any = added_any or resp.status_code in (200, 201, 204, 409)

    if user_object_id:
        user_payload = {"identifier": user_object_id, "principalType": "User", "groupUserAccessRight": "Member"}
        resp2 = requests.post(f"{POWERBI_API}/groups/{workspace_id}/users", headers=headers, json=user_payload, timeout=30)
        added_any = added_any or resp2.status_code in (200, 201, 204, 409)

    return added_any


def _table_rows_url(dataset_id: str, table: str, workspace_id: str) -> str:
    return f"{POWERBI_API}/groups/{workspace_id}/datasets/{dataset_id}/tables/{table}/rows"


# ─────────────────────────────────────────────────────────────
# DATASET / ROW PUSH HELPERS
# ─────────────────────────────────────────────────────────────
def _table_url(dataset_id: str, table: str, workspace_id: str) -> str:
    return f"{POWERBI_API}/groups/{workspace_id}/datasets/{dataset_id}/tables/{table}"


def sync_dataset_schema(dataset_id: str, workspace_id: str, app_headers: Dict[str, str], schema: dict) -> None:
    """Makes sure an ALREADY-EXISTING dataset's tables actually have every
    column AND measure build_dynamic_dataset_schema() currently expects.

    Step 1 of clone_and_preview_to_workspace finds a dataset by NAME and
    reuses it if one already exists -- it only calls create_dataset_with_token
    (which POSTs the full schema) the very first time a given report_name is
    deployed. Every deploy after that reuses the same dataset_id, whatever
    columns/measures it happened to have at creation time. If the schema this
    build expects has grown since then (e.g. a derived column like
    'Month'/'Year' got added to semantic_model_tables after the dataset
    already existed, or measures were added to build_dynamic_dataset_schema
    after the dataset was first created), the live dataset's table silently
    never gains it -- rows still push fine (Power BI just drops
    unrecognized/missing keys), so nothing errors here, but the Report
    Authoring SDK's addDataField() then fails with FailedToAddDataField for
    that field/measure on every role, forever, because it genuinely isn't
    part of the bound model. This function closes that gap: for each table
    in `schema`, GET the tables currently deployed and PUT an updated
    definition (Power BI's Update Table API additively merges columns and
    measures; it does not drop existing ones) whenever the expected column
    OR measure set isn't a subset of what's already there.

    NOTE: there is no "get a single table by name" endpoint in the Power BI
    REST API -- only "Get Tables", which lists every table in the dataset at
    once. An earlier version of this function GETed
    .../datasets/{id}/tables/{tableName} directly, which 404s unconditionally
    (it isn't a real endpoint) and made this whole function a silent no-op --
    the sync never ran, and pushed rows for a genuinely-missing column then
    failed at push time with a 404 ItemNotFound from the push-rows API
    instead. Fixed by listing all tables once and matching by name locally.
    https://learn.microsoft.com/en-us/rest/api/power-bi/push-datasets/tables-get-tables
    https://learn.microsoft.com/en-us/rest/api/power-bi/push-datasets/tables-update-tables
    """
    list_resp = requests.get(f"{POWERBI_API}/groups/{workspace_id}/datasets/{dataset_id}/tables",
                              headers=app_headers, timeout=30)
    if list_resp.status_code != 200:
        print(f"[powerbi_router] sync_dataset_schema: couldn't list tables for dataset {dataset_id} "
              f"({list_resp.status_code}) -- skipping schema sync entirely.", flush=True)
        return

    live_tables_by_name = {t["name"]: t for t in list_resp.json().get("value", [])}

    for table in schema.get("tables", []):
        table_name = table["name"]
        expected_cols = {c["name"] for c in table.get("columns", [])}
        expected_measures = {m["name"]: m for m in table.get("measures", [])}

        live_table = live_tables_by_name.get(table_name)
        if live_table is None:
            print(f"[powerbi_router] sync_dataset_schema: table '{table_name}' doesn't exist yet in the "
                  f"live dataset (unexpected for a reused dataset) -- skipping sync for it.", flush=True)
            continue

        live_cols = {c["name"] for c in live_table.get("columns", [])}
        live_measures = {m["name"]: m for m in live_table.get("measures", [])}

        missing_cols = expected_cols - live_cols
        missing_measures = set(expected_measures) - set(live_measures)

        if not missing_cols and not missing_measures:
            continue

        print(f"[powerbi_router] sync_dataset_schema: table '{table_name}' is missing "
              f"columns={missing_cols or set()} measures={missing_measures or set()} compared to the "
              f"current build -- updating table definition.", flush=True)
        put_body: Dict[str, Any] = {"name": table_name, "columns": table["columns"]}
        if table.get("measures"):
            put_body["measures"] = table["measures"]
        put_resp = requests.put(
            _table_url(dataset_id, table_name, workspace_id),
            headers=app_headers,
            json=put_body,
            timeout=30,
        )
        if put_resp.status_code not in (200, 201):
            print(f"[powerbi_router] sync_dataset_schema: PUT failed for table '{table_name}' "
                  f"({put_resp.status_code}): {put_resp.text}", flush=True)
        else:
            print(f"[powerbi_router] sync_dataset_schema: table '{table_name}' updated successfully.", flush=True)


def create_dataset_with_token(token: str, workspace_id: str, user_token: Optional[str], dataset_name: str, migration_id: Optional[str] = None) -> dict:
    schema = build_dynamic_dataset_schema(dataset_name, migration_id)
    headers_app = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    resp = requests.post(f"{POWERBI_API}/groups/{workspace_id}/datasets", headers=headers_app, json=schema, timeout=30)
    if resp.status_code in (200, 201):
        return resp.json()

    if user_token:
        headers_user = {"Authorization": f"Bearer {user_token}", "Content-Type": "application/json"}
        resp2 = requests.post(f"{POWERBI_API}/groups/{workspace_id}/datasets", headers=headers_user, json=schema, timeout=30)
        if resp2.status_code in (200, 201):
            return resp2.json()
        raise RuntimeError(f"Failed to create dataset: app={resp.status_code}, user={resp2.status_code} - {resp2.text}")

    raise RuntimeError(f"Failed to create dataset: {resp.status_code} - {resp.text}")


def _clear_table(dataset_id: str, table: str, workspace_id: str, app_headers: Dict[str, str]):
    requests.delete(_table_rows_url(dataset_id, table, workspace_id), headers=app_headers, timeout=30)


# ─────────────────────────────────────────────────────────────
# PYDANTIC MODELS
# ─────────────────────────────────────────────────────────────
class CreateWorkspaceRequest(BaseModel):
    name: str


class CloneToWorkspaceRequest(BaseModel):
    migration_id: Optional[str] = None
    visuals: List[Dict[str, Any]] = []
    detected_structure: Dict[str, Any] = {}
    report_name: str = "AI Analytics Report"
    target_workspace_id: Optional[str] = None

    class Config:
        extra = "allow"


class RefreshTokenRequest(BaseModel):
    workspace_id: Optional[str] = None
    report_id: Optional[str] = None
    dataset_id: Optional[str] = None


# ─────────────────────────────────────────────────────────────
# AUTH ROUTER
# ─────────────────────────────────────────────────────────────
auth_router = APIRouter(prefix="/auth", tags=["Power BI Auth"])


@auth_router.get("/login", summary="Get the Microsoft sign-in URL")
def login():
    auth_url = _msal().get_authorization_request_url(scopes=POWERBI_SCOPE, redirect_uri=REDIRECT_URI)
    return {"login_url": auth_url}


@auth_router.get("/callback", summary="OAuth redirect target -- exchanges the code and redirects to the frontend")
def callback(request: Request, code: Optional[str] = None):
    if not code:
        raise HTTPException(status_code=400, detail="No auth code received")

    result = _msal().acquire_token_by_authorization_code(
        code=code, scopes=POWERBI_SCOPE, redirect_uri=REDIRECT_URI,
    )
    if "access_token" not in result:
        raise HTTPException(status_code=401, detail=str(result))

    access_token = result["access_token"]
    id_claims = result.get("id_token_claims") or {}
    user_email = id_claims.get("preferred_username", "")
    user_object_id = id_claims.get("oid") or id_claims.get("sub")  # AAD object id

    # Session cookie fallback (best-effort -- may be blocked by third-party
    # cookie policies in some browsers, hence the localStorage path below).
    try:
        request.session["powerbi_access_token"] = access_token
        request.session["user_email"] = user_email
        request.session["user_object_id"] = user_object_id
    except Exception as e:
        print(f"[auth/callback] Session store skipped: {e}", flush=True)

    redirect_url = (
        f"{FRONTEND_URL}/auth/success"
        f"?access_token={quote(access_token, safe='')}"
        f"&user_email={quote(user_email, safe='')}"
    )
    return RedirectResponse(url=redirect_url)


@auth_router.get("/me", summary="Check whether the current request is authenticated")
def me(request: Request):
    try:
        _get_delegated_token(request)
    except RuntimeError:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return {"status": "authenticated", "user_email": request.session.get("user_email", "unknown")}


# ─────────────────────────────────────────────────────────────
# POWER BI ROUTER
# ─────────────────────────────────────────────────────────────
powerbi_router = APIRouter(prefix="/powerbi", tags=["Power BI"])


@powerbi_router.get("/workspaces", summary="List the signed-in user's Power BI workspaces")
async def list_workspaces(request: Request):
    try:
        resp = requests.get(f"{POWERBI_API}/groups", headers=_headers(request), timeout=30)
        if resp.status_code != 200:
            raise RuntimeError(f"{resp.status_code} - {resp.text}")
        workspaces = resp.json().get("value", [])
        return {"workspaces": workspaces, "count": len(workspaces)}
    except RuntimeError as e:
        raise HTTPException(status_code=401 if "authenticated" in str(e) else 500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@powerbi_router.get(
    "/schema",
    summary="Real semantic model schema, inferred live from Blob",
    description=(
        "Returns the same table/column list build_dynamic_dataset_schema() "
        "will deploy -- real names and types read straight from the CSV(s) "
        "in blob_config.json. Use this to populate the Data pane / field "
        "picker in the frontend so users bind visuals to real fields "
        "(Category, Region, TotalRevenue, ...) instead of the old "
        "fact_generic placeholder fields."
    ),
)
def get_real_schema():
    tables = []
    for table_name in blob_data_reader.list_tables():
        columns = blob_data_reader.infer_powerbi_schema(table_name)
        if columns:
            tables.append({"name": table_name, "columns": columns})
    if not tables:
        raise HTTPException(status_code=502, detail="Could not load any table schema from Blob -- check blob_config.json / SAS token.")
    return {"tables": tables}


@powerbi_router.post("/workspaces", summary="Create a new Power BI workspace")
async def create_new_workspace(req: CreateWorkspaceRequest, request: Request):
    try:
        resp = requests.post(f"{POWERBI_API}/groups", headers=_headers(request), json={"name": req.name}, timeout=30)
        if resp.status_code not in (200, 201):
            raise RuntimeError(f"{resp.status_code} - {resp.text}")
        ws = resp.json()
        return {"status": "created", "workspace_id": ws.get("id"), "name": ws.get("name")}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@powerbi_router.post(
    "/clone-and-preview-to-workspace",
    summary="Deploy: clone the blank template report into the target workspace and bind visual data",
    description=(
        "Clones TEMPLATE_REPORT_ID into target_workspace_id, creates/reuses a "
        "push dataset named after the report, pushes rows built from "
        "`visuals` (or, if omitted, a placeholder derived from migration_id's "
        "parsed Cognos visuals), and returns an edit-mode embed token."
    ),
)
async def clone_and_preview_to_workspace(payload: CloneToWorkspaceRequest, request: Request):
    try:
        if not TEMPLATE_REPORT_ID:
            raise HTTPException(status_code=500, detail="TEMPLATE_REPORT_ID not set in .env")
        if not POWERBI_WORKSPACE_ID:
            raise HTTPException(status_code=500, detail="POWERBI_WORKSPACE_ID (staging workspace) not set in .env")

        target_ws = payload.target_workspace_id or POWERBI_WORKSPACE_ID
        staging_ws = POWERBI_WORKSPACE_ID
        report_name = payload.report_name.strip() or "AI Analytics Report"

        app_token = _get_app_token()
        app_headers = {"Authorization": f"Bearer {app_token}", "Content-Type": "application/json"}
        try:
            user_token = _get_delegated_token(request)
        except RuntimeError:
            user_token = None

        # Step 0: make sure the service principal AND the signed-in user can
        # manage the target workspace. Previously only the SP was added here,
        # which meant the delegated-user Edit-mode GenerateToken call in Step 6
        # (t1) could silently 403 with no error surfaced, since that call
        # requires the actual signed-in user -- not just the SP -- to be a
        # workspace member.
        user_object_id = None
        try:
            user_object_id = request.session.get("user_object_id")
        except Exception:
            pass
        if user_token:
            if _ensure_sp_in_workspace(user_token, target_ws, user_object_id):
                time.sleep(2)

        # Step 1: find or create the push dataset in the target workspace
        target_dataset_id = None
        ds_resp = requests.get(f"{POWERBI_API}/groups/{target_ws}/datasets", headers=app_headers, timeout=30)
        if ds_resp.status_code == 200:
            for ds in ds_resp.json().get("value", []):
                if ds.get("name") == report_name:
                    target_dataset_id = ds["id"]
                    break
        if not target_dataset_id:
            target_dataset_id = create_dataset_with_token(app_token, target_ws, user_token, report_name, payload.migration_id)["id"]
        else:
            # Reusing a dataset created on a PAST deploy of this report_name --
            # its tables may predate columns/measures the current build
            # expects (see sync_dataset_schema's docstring). Bring it up to
            # date every time, not just on first creation, so a schema
            # change (e.g. adding a derived 'Month'/'Year' column, or adding
            # measures) doesn't silently strand old datasets with
            # FailedToAddDataField forever.
            current_schema = build_dynamic_dataset_schema(report_name, payload.migration_id)
            sync_dataset_schema(target_dataset_id, target_ws, app_headers, current_schema)

        # Step 2: two-hop clone (staging -> temp -> target), matching Power BI's
        # same-workspace clone restriction for reports bound to push datasets
        hop_a = requests.post(
            f"{POWERBI_API}/groups/{staging_ws}/reports/{TEMPLATE_REPORT_ID}/Clone",
            headers=app_headers, json={"name": f"__tmp_{report_name[:20]}", "targetWorkspaceId": staging_ws},
            timeout=60,
        )
        if hop_a.status_code not in (200, 201):
            raise RuntimeError(f"Clone step A failed ({hop_a.status_code}): {hop_a.text}")
        temp_report_id = hop_a.json().get("id")

        hop_b = requests.post(
            f"{POWERBI_API}/groups/{staging_ws}/reports/{temp_report_id}/Clone",
            headers=app_headers,
            json={"name": report_name, "targetWorkspaceId": target_ws, "targetModelId": target_dataset_id},
            timeout=60,
        )
        if hop_b.status_code not in (200, 201) and user_token:
            hop_b = requests.post(
                f"{POWERBI_API}/groups/{staging_ws}/reports/{temp_report_id}/Clone",
                headers={"Authorization": f"Bearer {user_token}", "Content-Type": "application/json"},
                json={"name": report_name, "targetWorkspaceId": target_ws, "targetModelId": target_dataset_id},
                timeout=60,
            )

        try:
            requests.delete(f"{POWERBI_API}/groups/{staging_ws}/reports/{temp_report_id}", headers=app_headers, timeout=30)
        except Exception:
            pass

        if hop_b.status_code not in (200, 201):
            raise RuntimeError(f"Clone step B failed ({hop_b.status_code}): {hop_b.text}")
        cloned = hop_b.json()
        report_id = cloned.get("id")

        # Step 3: verify the report is actually bound to target_dataset_id.
        # Clone's targetModelId (Step 2) is the PRIMARY bind mechanism now --
        # Power BI's Clone API associates the cloned report with the target
        # semantic model as part of cloning, so a separate blind Rebind call
        # right before opening Edit mode is no longer the primary path (it
        # was redundant, and doing it unconditionally is one more API call
        # for something to race against). We still verify it actually took
        # and only call Rebind as an explicit fallback if it didn't -- that
        # way if binding IS the problem, you get a clear error instead of a
        # silent mismatch that only shows up later as
        # ExplorationContainer_FailedToLoadModel_Default in the browser.
        report_check = requests.get(
            f"{POWERBI_API}/groups/{target_ws}/reports/{report_id}",
            headers=app_headers, timeout=30,
        )
        bound_dataset_id = report_check.json().get("datasetId") if report_check.status_code == 200 else None

        if bound_dataset_id != target_dataset_id:
            print(f"[powerbi_router] Clone's targetModelId didn't take (report bound to "
                  f"{bound_dataset_id!r}, expected {target_dataset_id!r}) -- falling back to explicit Rebind.", flush=True)
            rebind_resp = requests.post(
                f"{POWERBI_API}/groups/{target_ws}/reports/{report_id}/Rebind",
                headers=app_headers, json={"datasetId": target_dataset_id}, timeout=30,
            )
            if rebind_resp.status_code not in (200, 204):
                raise RuntimeError(
                    f"Report {report_id} is bound to dataset {bound_dataset_id!r} instead of "
                    f"{target_dataset_id!r}, and the Rebind fallback also failed "
                    f"({rebind_resp.status_code}): {rebind_resp.text}"
                )

        # Step 4: load the table(s) from Blob and push the REAL rows into the
        # matching real table(s) in the dataset (Fact_SalesData, etc.) -- no
        # more synthetic fact_generic/fact_visual_points rows built from
        # placeholder visual counts. The dataset now has the same shape as
        # your actual CSV, so the Data pane in Power BI shows real columns
        # and users build visuals against real fields directly.
        rows_pushed = push_real_table_data(target_dataset_id, target_ws, app_headers, payload.migration_id)

        # Step 4b: give the push dataset a moment to settle after the
        # clear+bulk-insert in push_real_table_data before we open an
        # Edit-mode (Explore container) embed against it. Edit mode opens a
        # live query connection to the model, which is much more sensitive to
        # a freshly-rewritten push dataset than View mode's cached rendering
        # -- this is the most common cause of
        # ExplorationContainer_FailedToLoadModel_Default / OpenConnectionError
        # right after a rebind+push, and it's why View mode succeeds a few
        # seconds later on the frontend's fallback.
        time.sleep(3)

        # Step 5: session bookkeeping (best-effort)
        try:
            request.session.update({
                "powerbi_dataset_id": target_dataset_id,
                "powerbi_report_id": report_id,
                "powerbi_user_workspace_id": target_ws,
            })
        except Exception:
            pass

        # Step 6: edit-mode embed token, falling back to view-mode
        embed_token, embed_mode = None, "edit"
        user_headers = {"Authorization": f"Bearer {user_token}", "Content-Type": "application/json"} if user_token else None

        token_attempt_errors: List[str] = []

        if user_headers:
            t1 = requests.post(
                f"{POWERBI_API}/groups/{target_ws}/reports/{report_id}/GenerateToken",
                headers=user_headers, json={"accessLevel": "Edit", "allowSaveAs": True}, timeout=30,
            )
            if t1.status_code == 200:
                embed_token = t1.json().get("token")
            else:
                msg = f"delegated-user Edit token failed ({t1.status_code}): {t1.text}"
                print(f"[powerbi_router] {msg}", flush=True)
                token_attempt_errors.append(msg)

        if not embed_token:
            t2 = requests.post(
                f"{POWERBI_API}/GenerateToken", headers=app_headers,
                json={
                    "datasets": [{"id": target_dataset_id}],
                    "reports": [{"id": report_id, "allowEdit": True}],
                    "targetWorkspaces": [{"id": target_ws}],
                },
                timeout=30,
            )
            if t2.status_code == 200:
                embed_token = t2.json().get("token")
            else:
                msg = f"SP multi-resource Edit token failed ({t2.status_code}): {t2.text}"
                print(f"[powerbi_router] {msg}", flush=True)
                token_attempt_errors.append(msg)

        if not embed_token:
            t3 = requests.post(
                f"{POWERBI_API}/groups/{target_ws}/reports/{report_id}/GenerateToken",
                headers=user_headers or app_headers, json={"accessLevel": "view"}, timeout=30,
            )
            if t3.status_code == 200:
                embed_token = t3.json().get("token")
                embed_mode = "view"
            else:
                msg = f"view-only fallback token failed ({t3.status_code}): {t3.text}"
                print(f"[powerbi_router] {msg}", flush=True)
                token_attempt_errors.append(msg)

        if not embed_token:
            raise RuntimeError(
                "Could not generate any embed token (edit or view). "
                f"Attempts: {'; '.join(token_attempt_errors)}"
            )

        embed_url = f"https://app.powerbi.com/reportEmbed?reportId={report_id}&groupId={target_ws}&autoAuth=false&ctid={AZURE_TENANT_ID}"
        edit_url = f"https://app.powerbi.com/groups/{target_ws}/reports/{report_id}/ReportSection?mode=EditAndUpdate&experience=power-bi"

        deployment = {
            "workspace_id": target_ws,
            "semantic_model_id": target_dataset_id,
            "report_id": report_id,
            "embed_mode": embed_mode,
            "deployed_at": datetime.utcnow().isoformat(),
        }
        if payload.migration_id:
            try:
                migration_store.set_powerbi_deployment(payload.migration_id, deployment)
            except Exception as e:
                # Non-fatal -- the deploy itself succeeded, just log that the
                # mapping wasn't persisted so refresh-token/re-open by
                # migration_id won't find it later.
                print(f"[powerbi_router] Could not persist deployment for migration "
                      f"{payload.migration_id}: {e}", flush=True)

        return {
            "status": "ready",
            "report_id": report_id,
            "dataset_id": target_dataset_id,
            "workspace_id": target_ws,
            "embed_url": embed_url,
            "embed_token": embed_token,
            "embed_mode": embed_mode,
            "edit_url": edit_url,
            "webUrl": cloned.get("webUrl", edit_url),
            "rows_pushed": rows_pushed,
            "token_attempt_errors": token_attempt_errors,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Deploy to Power BI failed: {str(e)}")


@powerbi_router.post("/refresh-embed-token", summary="Refresh an expiring embed token without re-cloning the report")
async def refresh_embed_token(req: RefreshTokenRequest, request: Request):
    try:
        workspace_id = req.workspace_id or request.session.get("powerbi_user_workspace_id") or POWERBI_WORKSPACE_ID
        report_id = req.report_id or request.session.get("powerbi_report_id")
        dataset_id = req.dataset_id or request.session.get("powerbi_dataset_id")
        if not report_id:
            raise HTTPException(status_code=400, detail="report_id is required")

        app_token = _get_app_token()
        embed_token, embed_mode = None, "edit"

        r1 = requests.post(
            f"{POWERBI_API}/groups/{workspace_id}/reports/{report_id}/GenerateToken",
            headers=_headers(request), json={"accessLevel": "Edit", "allowSaveAs": True}, timeout=30,
        )
        if r1.status_code == 200:
            embed_token = r1.json().get("token")
        else:
            v2_body = {"reports": [{"id": report_id, "allowEdit": True}], "targetWorkspaces": [{"id": workspace_id}]}
            if dataset_id:
                v2_body["datasets"] = [{"id": dataset_id}]
            r2 = requests.post(
                f"{POWERBI_API}/GenerateToken",
                headers={"Authorization": f"Bearer {app_token}", "Content-Type": "application/json"},
                json=v2_body, timeout=30,
            )
            if r2.status_code == 200:
                embed_token = r2.json().get("token")
            else:
                r3 = requests.post(
                    f"{POWERBI_API}/groups/{workspace_id}/reports/{report_id}/GenerateToken",
                    headers=_headers(request), json={"accessLevel": "view"}, timeout=30,
                )
                if r3.status_code == 200:
                    embed_token = r3.json().get("token")
                    embed_mode = "view"
                else:
                    raise HTTPException(status_code=502, detail=f"Token refresh failed: {r3.text}")

        return {"embed_token": embed_token, "embed_mode": embed_mode, "report_id": report_id, "workspace_id": workspace_id}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ─────────────────────────────────────────────────────────────
# BACKEND-GENERATED VISUALS -> FABRIC DEPLOY (app-only, no OAuth login)
# ─────────────────────────────────────────────────────────────
class DeployVisualReportRequest(BaseModel):
    migration_id: str
    report_display_name: Optional[str] = None
    fabric_workspace_id: Optional[str] = None    # defaults to FABRIC_WORKSPACE_ID env
    powerbi_workspace_id: Optional[str] = None   # defaults to POWERBI_WORKSPACE_ID env (usually same GUID as above)


@powerbi_router.post(
    "/deploy-visual-report",
    summary="Deploy the backend-generated visuals (TMDL model + PBIR report) for a migration_id, no OAuth login required",
    description=(
        "For local/no-browser testing: regenerates the .pbip project "
        "(tmdl_generator.generate_pbip_project + "
        "report_generator.generate_report_project) for migration_id into a "
        "persistent folder under the migration's output dir, deploys the "
        "semantic model then the report to Fabric via the service "
        "principal's client-credentials token (no delegated user auth, no "
        "/auth/login redirect), then requests a view-mode embed token for "
        "the deployed report with the same service principal. Requires: "
        "(1) the SP already added as Contributor/Admin on the target "
        "workspace, (2) 'Allow service principals to use Fabric/Power BI "
        "APIs' enabled in the admin portal, (3) FABRIC_TENANT_ID/"
        "CLIENT_ID/CLIENT_SECRET/WORKSPACE_ID set in .env. Returns "
        "embed_url/embed_token/report_id/semantic_model_id -- exactly "
        "what the frontend needs to mount the Power BI JS embed SDK."
    ),
)
async def deploy_visual_report(payload: DeployVisualReportRequest):
    if not migration_store.exists(payload.migration_id):
        raise HTTPException(status_code=404, detail=f"Unknown migration_id '{payload.migration_id}'")
    summary = migration_store.get_summary(payload.migration_id)
    if summary is None:
        raise HTTPException(status_code=409, detail="This migration hasn't been run yet -- call POST /run-migration first")

    fabric_ws = payload.fabric_workspace_id or FABRIC_WORKSPACE_ID
    powerbi_ws = payload.powerbi_workspace_id or POWERBI_WORKSPACE_ID or fabric_ws
    if not fabric_ws:
        raise HTTPException(status_code=500, detail="FABRIC_WORKSPACE_ID not set in .env (or pass fabric_workspace_id in the request)")

    display_name = (payload.report_display_name or summary.get("report_name") or "AI_Analytics_Report").strip()
    safe_name = "".join(c if c.isalnum() or c in "_-" else "_" for c in display_name) or "AI_Analytics_Report"

    # Step 1: regenerate the .pbip project into a persistent folder (the
    # /export endpoint in api.py uses a TemporaryDirectory that gets
    # deleted after zipping -- we need the files to still be on disk to
    # read them for the Fabric deploy below).
    pbip_dir = os.path.join(migration_store.output_dir(payload.migration_id), "pbip")
    try:
        generate_pbip_project(summary, safe_name, pbip_dir)
        generate_report_project(summary, safe_name, pbip_dir)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate .pbip project: {e}")

    project_root = os.path.join(pbip_dir, safe_name)
    sm_folder = os.path.join(project_root, f"{safe_name}.SemanticModel")
    report_folder = os.path.join(project_root, f"{safe_name}.Report")

    # Step 2: deploy semantic model, then report, to Fabric (app-only).
    try:
        client = FabricClient()
        client.workspace_id = fabric_ws  # override .env default if payload specified one
        sm_result = client.deploy_semantic_model_from_tmdl(sm_folder, safe_name)
        semantic_model_id = sm_result["semantic_model_id"]
        if not semantic_model_id:
            raise FabricDeploymentError("Semantic model deployed but Fabric didn't return an id -- check the workspace manually.")

        report_result = client.deploy_report_from_pbir(report_folder, safe_name, semantic_model_id)
        report_id = report_result["report_id"]
        if not report_id:
            raise FabricDeploymentError("Report deployed but Fabric didn't return an id -- check the workspace manually.")
    except FabricDeploymentError as e:
        raise HTTPException(status_code=502, detail=str(e))

    # Step 3: view-mode embed token, service principal only (no user login).
    try:
        app_token = _get_app_token()
    except RuntimeError as e:
        raise HTTPException(status_code=502, detail=f"Semantic model + report deployed OK (semantic_model_id={semantic_model_id}, report_id={report_id}) but generating the embed token failed: {e}")

    app_headers = {"Authorization": f"Bearer {app_token}", "Content-Type": "application/json"}
    token_resp = requests.post(
        f"{POWERBI_API}/groups/{powerbi_ws}/reports/{report_id}/GenerateToken",
        headers=app_headers, json={"accessLevel": "view"}, timeout=30,
    )
    if token_resp.status_code != 200:
        raise HTTPException(
            status_code=502,
            detail=f"Semantic model + report deployed OK (semantic_model_id={semantic_model_id}, report_id={report_id}) "
                   f"but GenerateToken failed: {token_resp.status_code} - {token_resp.text}",
        )
    embed_token = token_resp.json().get("token")

    embed_url = f"https://app.powerbi.com/reportEmbed?reportId={report_id}&groupId={powerbi_ws}&autoAuth=false&ctid={AZURE_TENANT_ID}"

    return {
        "status": "ready",
        "migration_id": payload.migration_id,
        "report_id": report_id,
        "semantic_model_id": semantic_model_id,
        "workspace_id": powerbi_ws,
        "embed_url": embed_url,
        "embed_token": embed_token,
        "embed_mode": "view",
    }