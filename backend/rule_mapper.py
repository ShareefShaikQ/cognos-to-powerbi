"""
rule_mapper.py
Deterministic mapping engine. Handles simple/moderate data items directly
-- no LLM call, no cost, fully predictable output. This is the "rules-first"
half of the hybrid engine.

v2.1: Fixed spaced column names in bracket repair, expanded parameter leak
stripping, and added standardized field objects for Power BI Authoring SDK.
"""

import json
import re
from table_mapping import infer_table_name


def clean_field_ref(expression: str) -> str:
    """[Pkg].[Table].[Column] -> Column (best-effort last-bracket extraction).
    Strips parameter conditions and fixes malformed bracket syntax automatically.
    """
    if not expression:
        return ""

    # 1. Strip parameter/filter leaks (e.g., "= ?pRegion", "IN (?pRegion)", or "= #prompt(...)#")
    cleaned = re.sub(r"\s*(=|>|<|!=|IN)\s*.*$", "", expression, flags=re.IGNORECASE).strip()

    # 2. Fix unbalanced/nested bracket syntax (e.g., "[Fiscal Year[C].[C_Sales_DM]." -> "[Fiscal Year]")
    # Uses [^\]\[]+ to support spaces and special characters inside column names
    cleaned = re.sub(r"\[([^\]\[]+)\[.*$", r"[\1]", cleaned)

    # 3. Extract bracketed identifiers
    matches = re.findall(r"\[([^\]]+)\]", cleaned)
    return matches[-1].strip() if matches else cleaned.strip()


def map_simple_or_moderate(item: dict, segment_table_map: dict) -> dict:
    name = item["name"]
    expr = item["expression"]
    agg = item["aggregate"]

    # Clean the column name upfront
    cleaned_col = clean_field_ref(expr)
    table = infer_table_name(expr, name, segment_table_map)

    # Attempt auto-cleaning if flagged as malformed by the parser
    if item.get("malformed"):
        if cleaned_col and re.match(r"^[A-Za-z0-9_\s]+$", cleaned_col):
            if agg == "none":
                return {
                    "name": name,
                    "target": "power_query_column",
                    "table": table,
                    "column": cleaned_col,
                    "output": f'#"Renamed Columns"[{cleaned_col}] -- direct passthrough column, source: {cleaned_col}',
                }
            elif agg == "total":
                dax = f"{name.replace(' ', '_')} = SUM('{table}'[{cleaned_col}])"
                return {
                    "name": name,
                    "target": "dax_measure",
                    "table": table,
                    "column": cleaned_col,
                    "output": dax,
                }

        return {
            "name": name,
            "target": "needs_review",
            "output": None,
            "reason": "flagged by parser as malformed/suspicious expression",
        }

    # Plain column reference, no aggregation
    if agg == "none":
        return {
            "name": name,
            "target": "power_query_column",
            "table": table,
            "column": cleaned_col,
            "output": f'#"Renamed Columns"[{cleaned_col}] -- direct passthrough column, source: {cleaned_col}',
        }

    # Simple SUM-style aggregate
    if agg == "total" and "total(" not in expr.lower():
        dax = f"{name.replace(' ', '_')} = SUM('{table}'[{cleaned_col}])"
        return {
            "name": name,
            "target": "dax_measure",
            "table": table,
            "column": cleaned_col,
            "output": dax,
        }

    # Ratio of two totals: total(A) / total(B) -> simple DAX division measure
    ratio_match = re.match(
        r"total\(\[.*?\]\.\[.*?\]\.\[(.+?)\]\)\s*/\s*total\(\[.*?\]\.\[.*?\]\.\[(.+?)\]\)",
        expr,
        re.IGNORECASE,
    )
    if ratio_match:
        numerator = clean_field_ref(ratio_match.group(1))
        denominator = clean_field_ref(ratio_match.group(2))
        measure_name = name.replace(" ", "_")
        dax = (
            f"{measure_name} = DIVIDE(SUM('{table}'[{numerator}]), "
            f"SUM('{table}'[{denominator}]), BLANK())"
        )
        return {
            "name": name,
            "target": "dax_measure",
            "table": table,
            "column": measure_name,
            "output": dax,
        }

    # Fallback
    return {"name": name, "target": "unmapped", "output": None}


def map_filter_to_rls_or_parameter(
    filter_expression: str, segment_table_map: dict = None, data_items: list = None
) -> dict:
    """Cognos prompted filters become either a Power BI report-level
    parameter or an RLS role filter.

    `data_items` (optional): the owning query's parsed data_items list
    (parser.py's `dataItem` dicts, each with `name`/`source_column`). Cognos
    sometimes names the *filter expression's* column differently from the
    *published* column: e.g. Query1's "Year" data item has
    expression "...[Year_]" (source_column="Year_") but is stored in the
    semantic model / pushed dataset under the friendly name "Year" (see
    main.py's `power_query_column` branch, which uses `item["name"]`, not
    `source_column`, as the model column name). Without cross-referencing
    data_items here, a filter on that same field resolves to "Year_" --
    a column that doesn't exist in the deployed model -- and any Slicer/RLS
    built from it gets rejected by the Power BI SDK
    ("All fields rejected by visual schema").
    """
    expr = filter_expression.strip()

    # Try #prompt('Name','type')# style first
    hash_prompt_match = re.search(r"#\s*prompt\(\s*'([^']+)'", expr)
    if hash_prompt_match:
        param_name = hash_prompt_match.group(1)
        left_side = expr[: expr.find("#")]
    else:
        # ?pName? style
        q_prompt_match = re.search(r"=\s*\?p?(\w+)\??\s*$", expr)
        if not q_prompt_match:
            return {"raw": filter_expression, "mapped": False}
        param_name = q_prompt_match.group(1)
        left_side = expr[: q_prompt_match.start()]

    column = clean_field_ref(left_side)
    if not column:
        return {"raw": filter_expression, "mapped": False}

    # Resolve to the published model column name if this filter's raw
    # column differs from it (see docstring above).
    for item in data_items or []:
        if item.get("source_column") == column and item.get("name") and item["name"] != column:
            column = item["name"]
            break

    table = infer_table_name(filter_expression, column, segment_table_map or {})
    return {
        "raw": filter_expression,
        "mapped": True,
        "table": table,
        "column": column,
        "suggested_powerbi_parameter": param_name,
        "draft_rls_filter": f"'{table}'[{column}] = SELECTEDVALUE(Params[{param_name}])",
        "decision_needed": "parameter (self-service filter) vs RLS role (security) -- confirm with report owner",
    }