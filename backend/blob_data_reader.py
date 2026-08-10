"""
blob_data_reader.py
Reads the real CSVs referenced in blob_config.json (via blob_storage.py).
This is intentionally the ONLY module that touches pandas for blob reads,
mirroring how blob_storage.py is the only module that knows blob_config.json
exists. tmdl_generator.py reads blob_config.json for Power Query M
partitions (the Fabric/TMDL pipeline); this module reads the same config
for the Power BI push-dataset deploy flow in powerbi_router.py.

WHAT POWERBI_ROUTER.PY USES FROM HERE (the main, current path):
    list_tables() -> List[str]
        Every table configured in blob_config.json.
    infer_powerbi_schema(table_name) -> [{"name": ..., "dataType": ...}, ...] | None
        Real column names + push-dataset types, inferred straight from the
        CSV. This is what makes the deployed dataset show your actual
        columns (Category, Region, TotalRevenue, ...) instead of the old
        hardcoded fact_generic/MetricName schema.
    get_dataframe(table_name) / dataframe_to_push_rows(df)
        Load a table's real rows and convert them into the row-dict shape
        the Power BI push API expects, so the WHOLE real table gets pushed
        into the matching real table in the dataset (see
        powerbi_router.push_real_table_data).

    Because the whole table is pushed as-is, visuals are built against real
    fields directly inside the embedded Power BI report editor (drag
    Category/Region/TotalRevenue onto the canvas) -- there's no more
    per-visual synthetic row computation needed for the dataset itself.

OPTIONAL, NOT CURRENTLY WIRED IN:
    resolve_visual_data(fields, chart_type) -> dict | None
        Kept as a utility for a future "auto-build these specific visuals
        with pre-aggregated data" feature. Given a DesignerField[] binding
        and a chart_type, it groups/aggregates the real dataframe into
        chart-ready data ({"value": ...} for a kpi, {"data": {"x": ...,
        "series": ...}} for bar/column/line/area, etc.). Not called by the
        current deploy endpoint -- see push_real_table_data() instead.
"""
import io
import time
from typing import Any, Dict, List, Optional

import pandas as pd
import requests

from blob_storage import BlobStorage

_blob = BlobStorage()

# Small in-memory cache so a report with 10 visuals bound to the same table
# doesn't refetch the same CSV 10 times per deploy. Keyed by table name.
_CACHE_TTL_SECONDS = 120
_df_cache: Dict[str, "tuple[float, pd.DataFrame]"] = {}

AGG_FUNCS = {
    "sum": "sum",
    "count": "count",
    "average": "mean",
    "avg": "mean",
    "mean": "mean",
    "min": "min",
    "max": "max",
    "distinctcount": "nunique",
}
DEFAULT_AGG = "sum"

MAX_CATEGORIES = 50       # cap bar/pie/line groups so a deploy can't push megabytes of rows
MAX_SCATTER_POINTS = 500
MAX_TABLE_ROWS = 200


# pandas dtype -> Power BI push-dataset dataType. Push datasets only accept
# these exact strings (case-sensitive): Int64, Double, Bool, DateTime, String.
PUSH_DATASET_TYPE_MAP = {
    "int64": "Int64",
    "int32": "Int64",
    "float64": "Double",
    "float32": "Double",
    "bool": "Bool",
    "datetime64[ns]": "DateTime",
    "datetime64[us]": "DateTime",
    "object": "String",
    "category": "String",
}


def list_tables() -> List[str]:
    """Every table name configured in blob_config.json -- i.e. every real
    table that should exist in the deployed semantic model."""
    return _blob.list_configured_tables()


def get_dataframe(table_name: str) -> Optional[pd.DataFrame]:
    """Public wrapper so callers outside this module (powerbi_router.py)
    can pull the real dataframe for a table without reaching into the
    private cache directly."""
    return _load_dataframe(table_name)


def infer_powerbi_schema(table_name: str) -> Optional[List[Dict[str, str]]]:
    """Real column list + Power BI push-dataset types for `table_name`,
    inferred straight from the CSV in Blob -- this is what makes the
    deployed dataset show your actual columns (Category, Region, Revenue,
    ...) instead of the old hardcoded fact_generic/MetricName schema."""
    df = _load_dataframe(table_name)
    if df is None:
        return None

    # Same date-sniffing pass as infer_column_types.py -- CSV has no native
    # date dtype, so plain string columns that are actually dates need to be
    # detected after the fact.
    for col in df.select_dtypes(include=["object"]).columns:
        converted = pd.to_datetime(df[col], errors="coerce", format="mixed")
        if converted.notna().mean() > 0.95:
            df[col] = converted

    columns = []
    for col in df.columns:
        dtype_str = str(df[col].dtype)
        pbi_type = PUSH_DATASET_TYPE_MAP.get(dtype_str, "String")
        columns.append({"name": str(col), "dataType": pbi_type})
    return columns


def dataframe_to_push_rows(df: pd.DataFrame) -> List[Dict[str, Any]]:
    """Convert a dataframe into JSON-safe row dicts for the Power BI push
    API: NaN -> None, Timestamps -> ISO strings, numpy scalars -> native
    Python types."""
    clean = df.copy()
    # NOTE: don't do clean.select_dtypes(include=["datetime64[ns]", "datetime64[us]"])
    # -- newer pandas rejects unit-specific dtype strings there ("'datetime64[us]'
    # is too specific of a frequency, try passing 'datetime64'"). Checking each
    # column with is_datetime64_any_dtype works across pandas versions/units.
    for col in clean.columns:
        if pd.api.types.is_datetime64_any_dtype(clean[col]):
            clean[col] = clean[col].dt.strftime("%Y-%m-%dT%H:%M:%S")
    clean = clean.where(pd.notnull(clean), None)
    return clean.to_dict(orient="records")


def _load_dataframe(table_name: str) -> Optional[pd.DataFrame]:
    """Fetch + parse the CSV for `table_name`, using blob_config.json via
    blob_storage.py. Cached briefly so one deploy doesn't hammer Blob."""
    now = time.time()
    cached = _df_cache.get(table_name)
    if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
        return cached[1]

    if not _blob.table_exists(table_name):
        return None

    blob_url = _blob.get_blob_url(table_name)
    if not blob_url:
        return None

    try:
        resp = requests.get(blob_url, timeout=30)
        resp.raise_for_status()
        delimiter = _blob.get_delimiter(table_name) or ","
        has_header = 0 if _blob.has_headers(table_name) else None
        df = pd.read_csv(io.StringIO(resp.text), delimiter=delimiter, header=has_header)
        _df_cache[table_name] = (now, df)
        return df
    except Exception as e:
        print(f"[blob_data_reader] Failed to load '{table_name}': {e}")
        return None


def _split_fields(fields: List[Dict[str, Any]]):
    """DesignerField[] -> (dimension_fields, measure_fields). A field counts
    as a measure if isMeasure is true OR it has an aggregation set OR its
    role is 'values'/'tooltips'; everything else (axis/rows/columns/legend
    without isMeasure) is a grouping dimension."""
    dims, measures = [], []
    for f in fields or []:
        role = (f.get("role") or "").lower()
        if f.get("isMeasure") or f.get("aggregation") or role in ("values", "tooltips"):
            measures.append(f)
        else:
            dims.append(f)
    return dims, measures


def _agg_series(df: pd.DataFrame, dim_col: str, measure: Dict[str, Any]) -> Optional[pd.Series]:
    col = measure.get("column")
    if col not in df.columns:
        return None
    func = AGG_FUNCS.get((measure.get("aggregation") or DEFAULT_AGG).lower(), "sum")
    try:
        grouped = df.groupby(dim_col)[col].agg(func)
        return grouped.sort_values(ascending=False).head(MAX_CATEGORIES)
    except Exception:
        return None


def resolve_visual_data(fields: List[Dict[str, Any]], chart_type: str) -> Optional[Dict[str, Any]]:
    if not fields:
        return None

    table_name = fields[0].get("table")
    if not table_name:
        return None
    df = _load_dataframe(table_name)
    if df is None or df.empty:
        return None

    dims, measures = _split_fields(fields)
    chart_type = (chart_type or "").lower()

    try:
        # ---- KPI / card: one aggregated scalar ----
        if chart_type == "kpi":
            if not measures:
                return None
            m = measures[0]
            if m["column"] not in df.columns:
                return None
            func = AGG_FUNCS.get((m.get("aggregation") or DEFAULT_AGG).lower(), "sum")
            value = df[m["column"]].agg(func)
            return {"value": float(value)}

        # ---- pie / donut: one dimension, one measure ----
        if chart_type in ("pie", "donut"):
            if not dims or not measures:
                return None
            grouped = _agg_series(df, dims[0]["column"], measures[0])
            if grouped is None:
                return None
            return {"data": {"labels": [str(i) for i in grouped.index], "values": [float(v) for v in grouped.values]}}

        # ---- bar / column / line / area: one dimension, 1+ measures ----
        if chart_type in ("bar", "column", "stacked_bar", "line", "area"):
            if not dims or not measures:
                return None
            dim_col = dims[0]["column"]
            if dim_col not in df.columns:
                return None
            categories = None
            series: Dict[str, List[float]] = {}
            for m in measures:
                grouped = _agg_series(df, dim_col, m)
                if grouped is None:
                    continue
                if categories is None:
                    categories = [str(i) for i in grouped.index]
                    series[m["column"]] = [float(v) for v in grouped.values]
                else:
                    # keep every measure aligned to the first measure's category order
                    series[m["column"]] = [float(df[df[dim_col] == c][m["column"]].agg(
                        AGG_FUNCS.get((m.get("aggregation") or DEFAULT_AGG).lower(), "sum")
                    )) for c in grouped.index] if categories else []
            if not categories or not series:
                return None
            return {"data": {"x": categories, "series": series}}

        # ---- scatter: two measures (x, y), optional dimension for category ----
        if chart_type == "scatter":
            if len(measures) < 2:
                return None
            x_col, y_col = measures[0]["column"], measures[1]["column"]
            if x_col not in df.columns or y_col not in df.columns:
                return None
            sample = df[[x_col, y_col]].dropna().head(MAX_SCATTER_POINTS)
            return {
                "x_axis_column": x_col,
                "y_axis_columns": [y_col],
                "data": {"x": sample[x_col].astype(float).tolist(), "y": sample[y_col].astype(float).tolist()},
            }

        # ---- funnel / histogram: dimension + single measure, same shape as bar ----
        if chart_type in ("funnel", "histogram"):
            if not dims or not measures:
                return None
            grouped = _agg_series(df, dims[0]["column"], measures[0])
            if grouped is None:
                return None
            key = "stages" if chart_type == "funnel" else "bins"
            val_key = "values" if chart_type == "funnel" else "counts"
            return {"data": {key: [str(i) for i in grouped.index], val_key: [float(v) for v in grouped.values]}}

        # ---- table / matrix: raw rows for the selected columns ----
        if chart_type in ("table", "matrix"):
            cols = [f["column"] for f in fields if f.get("column") in df.columns]
            if not cols:
                return None
            rows = df[cols].head(MAX_TABLE_ROWS).to_dict(orient="records")
            return {"data": {"rows": rows}}

    except Exception as e:
        print(f"[blob_data_reader] resolve_visual_data failed for chart_type={chart_type}: {e}")
        return None

    return None