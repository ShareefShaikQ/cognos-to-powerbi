


# """
# response_shapers.py
# NEW FILE.

# Pure functions that translate the pipeline's internal migration_summary.json
# shape into the JSON shape the frontend's TypeScript normalizers expect.
# Kept separate from api.py so the transformation logic is easy to unit test,
# and separate from the parser/pipeline modules so nothing about how Cognos
# XML gets parsed has to change to satisfy the frontend's contract.

# Two real gaps to know about, both called out inline below:

# 1. visual_parser.py's chart visuals store field assignments as
#    {"category": [...], "series": [...], "values": [...]} (arrays of column
#    names). The frontend expects fields as a flat list of
#    {"name": ..., "role": ...} objects. This module does that conversion.

# 2. visual_parser.py does NOT currently record which Cognos report *page* a
#    visual belongs to (layout_parser.py has page structure, but the two
#    parsers run independently and aren't cross-referenced). Until that's
#    threaded through, every visual is reported on a single page. If you want
#    real multi-page fidelity, visual_parser.parse_visuals() needs to attach
#    a page name to each visual dict at parse time -- that's a parser change,
#    not something fixable at the response-shaping layer.
# """
# import os
# from typing import Optional


# def _fields_from_chart_slots(fields: dict) -> list:
#     out = []
#     for col in fields.get("category", []) or []:
#         out.append({"name": col, "role": "dimension"})
#     for col in fields.get("series", []) or []:
#         out.append({"name": col, "role": "dimension"})
#     for col in fields.get("values", []) or []:
#         out.append({"name": col, "role": "measure"})
#     return out


# def shape_visuals(summary: dict) -> list:
#     out = []
#     for v in summary.get("visuals", []) or []:
#         raw_fields = v.get("fields")
#         if isinstance(raw_fields, dict):
#             fields = _fields_from_chart_slots(raw_fields)
#         else:
#             # List/table visuals store flat "columns" instead of "fields".
#             fields = [{"name": col, "role": "attribute"} for col in v.get("columns", []) or []]

#         visual_type = v.get("chart_type") or v.get("visual_type") or "table"
#         name = v.get("title") or v.get("name") or f"{visual_type.title()} ({v.get('query') or 'unknown query'})"

#         out.append({
#             "id": v.get("id"),
#             "name": name,
#             "type": visual_type,
#             "page": None,  # see module docstring, gap #2
#             "query": v.get("query"),
#             "fields": fields,
#         })
#     return out


# def shape_report_layout(summary: dict) -> dict:
#     """Groups every visual under a single page (see module docstring, gap
#     #2). Uses the first Cognos page name from layout_parser's output for
#     display purposes if one exists."""
#     visuals = shape_visuals(summary)
#     layout_pages = (summary.get("layout") or {}).get("pages") or []
#     page_name = layout_pages[0].get("page_name") if layout_pages else "Page 1"
#     return {"pages": [{"name": page_name, "display_name": page_name, "visuals": visuals}]}


# def shape_semantic_model(summary: dict) -> dict:
#     tables_dict = summary.get("semantic_model_tables", {}) or {}
#     tables = []
#     for name, t in tables_dict.items():
#         tables.append({
#             "name": name,
#             "is_hidden": False,
#             "columns": [
#                 {
#                     "name": c.get("name"),
#                     "data_type": c.get("data_type", "string"),
#                     "source_column": c.get("source_column", c.get("name")),
#                     "is_hidden": bool(c.get("is_hidden", False)),
#                 }
#                 for c in t.get("columns", [])
#             ],
#             "measures": [
#                 {
#                     "name": m.get("name"),
#                     # tmdl_generator/main.py call this key "dax", not
#                     # "expression" -- kept as "dax" here too since the
#                     # frontend's normalizer already accepts either key.
#                     "dax": m.get("dax", ""),
#                     "is_hidden": False,
#                     "description": "Needs human review" if m.get("needs_human_review") else None,
#                 }
#                 for m in t.get("measures", [])
#             ],
#             "partitions": [],  # not tracked per-table until export time (tmdl_generator builds these at export, not before)
#         })
#     return {
#         "name": summary.get("report_name", "Semantic Model"),
#         "tables": tables,
#         # No relationship inference exists yet anywhere in the pipeline
#         # (rule_mapper/build_semantic_model don't compute FK relationships
#         # between tables) -- always empty until that's built.
#         "relationships": [],
#     }


# def _shape_prompt_parameters(summary: dict) -> list:
#     """Merge the bare prompt-parameter names with the resolved table/column
#     each one maps to (via filter_to_powerbi_mappings), deduplicated by
#     param name -- one Cognos prompt can appear as a repeated detailFilter
#     across several queries (see main.py's `seen_filters` dedupe), but it
#     should still surface once here."""
#     by_param: dict = {}
#     for m in summary.get("filter_to_powerbi_mappings", []) or []:
#         if not m.get("mapped"):
#             continue
#         param = m.get("suggested_powerbi_parameter")
#         if not param or param in by_param:
#             continue
#         by_param[param] = {
#             "name": param,
#             "type": "text",
#             "table": m.get("table"),
#             "column": m.get("column"),
#             "required": True,
#         }

#     # Any bare name from parser.py's prompt_parameters that didn't resolve
#     # to a table/column (e.g. a malformed filter expression) still gets
#     # surfaced, just without a binding -- so the UI can show it as
#     # "needs review" instead of silently dropping it.
#     for name in summary.get("prompt_parameters", []) or []:
#         if name not in by_param:
#             by_param[name] = {"name": name, "type": "text", "table": None, "column": None, "required": True}

#     return list(by_param.values())


# def build_stages(meta: dict, summary: Optional[dict]) -> list:
#     has_ai_key = bool(os.environ.get("AZURE_OPENAI_API_KEY"))
#     report_generated = bool(meta.get("report_layout_override"))
#     exported = bool(meta.get("exports"))
#     summary = summary or {}

#     return [
#         {"stage": "upload", "status": "complete"},
#         {"stage": "parse", "status": "complete" if summary.get("num_queries") is not None else "pending"},
#         {"stage": "complexity", "status": "complete" if summary.get("complexity_summary") else "pending"},
#         {"stage": "rule_mapping", "status": "complete" if summary.get("rule_based_items") is not None else "pending"},
#         {
#             "stage": "ai_mapping",
#             "status": "complete" if summary.get("ai_generated_items") is not None else "pending",
#             "detail": None if has_ai_key else "AZURE_OPENAI_API_KEY not set -- complex items were skipped, not AI-mapped",
#         },
#         {"stage": "semantic_model", "status": "complete" if summary.get("semantic_model_tables") else "pending"},
#         {"stage": "report", "status": "complete" if report_generated else "pending"},
#         {"stage": "export", "status": "complete" if exported else "pending"},
#     ]


# def shape_migration_summary(migration_id: str, meta: dict, summary: dict) -> dict:
#     tables = summary.get("semantic_model_tables", {}) or {}
#     total_measures = sum(len(t.get("measures", []) or []) for t in tables.values())
#     visuals = summary.get("visuals", []) or []

#     complexity = summary.get("complexity_summary", {}) or {}
#     # complexity_scorer.py buckets into 5 levels; the frontend's UI only has
#     # 4 (simple/moderate/complex/very_complex) -- moderate_complex folds
#     # into "complex" here.
#     complexity_breakdown = {
#         "simple": complexity.get("simple", 0),
#         "moderate": complexity.get("moderate", 0),
#         "complex": complexity.get("moderate_complex", 0),
#         "very_complex": complexity.get("complex", 0),
#     }

#     warnings = []
#     for w in summary.get("parse_warnings", []) or []:
#         warnings.append({"id": f"parse_{len(warnings)}", "severity": "warning", "message": w, "source": "parser"})
#     for item in summary.get("ai_needs_human_review", []) or []:
#         warnings.append({
#             "id": f"ai_review_{len(warnings)}",
#             "severity": "warning",
#             "message": f"AI-mapped item needs human review: {item}",
#             "source": "ai_fallback",
#         })
#     for item in summary.get("unmapped_items", []) or []:
#         warnings.append({
#             "id": f"unmapped_{len(warnings)}",
#             "severity": "error",
#             "message": f"Could not map: {item}",
#             "source": "mapper",
#         })

#     return {
#         "migration_id": migration_id,
#         "report_name": summary.get("report_name", "Untitled report"),
#         "package": summary.get("package", "\u2014"),
#         "status": meta.get("status", "complete"),
#         "total_queries": summary.get("num_queries", 0),
#         "total_tables": len(tables),
#         "total_measures": total_measures,
#         "total_visuals": len(visuals),
#         "rule_mapped": summary.get("rule_based_items", 0),
#         "ai_mapped": summary.get("ai_generated_items", 0),
#         "needs_review": len(summary.get("needs_review_items", []) or []),
#         "complex_items": complexity_breakdown["complex"] + complexity_breakdown["very_complex"],
#         "complexity_breakdown": complexity_breakdown,
#         # NOTE: summary["prompt_parameters"] (from parser.py) is just a flat
#         # list of bare names (e.g. ["Category", "Region", "Year"]) scraped
#         # out of the raw ?pName? tokens -- it has no table/column binding,
#         # so it's useless for actually building a Power BI filter/slicer.
#         # main.py separately builds "filter_to_powerbi_mappings" (via
#         # rule_mapper.map_filter_to_rls_or_parameter), which DOES carry the
#         # resolved {table, column, suggested_powerbi_parameter} for each
#         # prompted filter -- but that field was never being forwarded to
#         # the frontend. Build the richer, deduplicated object list here so
#         # the report-authoring canvas (fromCognos.ts) can turn each Cognos
#         # prompt into an actual bound Slicer visual instead of the prompt
#         # being dropped on the floor after parsing.
#         "prompt_parameters": _shape_prompt_parameters(summary),
#         "warnings": warnings,
#         "stages": build_stages(meta, summary),
#     }





"""
response_shapers.py
NEW FILE.

Pure functions that translate the pipeline's internal migration_summary.json
shape into the JSON shape the frontend's TypeScript normalizers expect.
Kept separate from api.py so the transformation logic is easy to unit test,
and separate from the parser/pipeline modules so nothing about how Cognos
XML gets parsed has to change to satisfy the frontend's contract.

Two real gaps to know about, both called out inline below:

1. visual_parser.py's chart visuals store field assignments as
   {"category": [...], "series": [...], "values": [...]} (arrays of column
   names). The frontend expects fields as a flat list of
   {"name": ..., "role": ...} objects. This module does that conversion.

2. visual_parser.py does NOT currently record which Cognos report *page* a
   visual belongs to (layout_parser.py has page structure, but the two
   parsers run independently and aren't cross-referenced). Until that's
   threaded through, every visual is reported on a single page. If you want
   real multi-page fidelity, visual_parser.parse_visuals() needs to attach
   a page name to each visual dict at parse time -- that's a parser change,
   not something fixable at the response-shaping layer.
"""
import os
from typing import Optional


def _fields_from_chart_slots(fields: dict) -> list:
    out = []
    for col in fields.get("category", []) or []:
        out.append({"name": col, "role": "dimension"})
    for col in fields.get("series", []) or []:
        out.append({"name": col, "role": "dimension"})
    for col in fields.get("values", []) or []:
        out.append({"name": col, "role": "measure"})
    return out


def shape_visuals(summary: dict) -> list:
    out = []
    for v in summary.get("visuals", []) or []:
        raw_fields = v.get("fields")
        if isinstance(raw_fields, dict):
            fields = _fields_from_chart_slots(raw_fields)
        else:
            # List/table visuals store flat "columns" instead of "fields".
            fields = [{"name": col, "role": "attribute"} for col in v.get("columns", []) or []]

        visual_type = v.get("chart_type") or v.get("visual_type") or "table"
        name = v.get("title") or v.get("name") or f"{visual_type.title()} ({v.get('query') or 'unknown query'})"

        out.append({
            "id": v.get("id"),
            "name": name,
            "type": visual_type,
            "page": None,  # see module docstring, gap #2
            "query": v.get("query"),
            "fields": fields,
        })
    return out


def shape_report_layout(summary: dict) -> dict:
    """Groups every visual under a single page (see module docstring, gap
    #2). Uses the first Cognos page name from layout_parser's output for
    display purposes if one exists."""
    visuals = shape_visuals(summary)
    layout_pages = (summary.get("layout") or {}).get("pages") or []
    page_name = layout_pages[0].get("page_name") if layout_pages else "Page 1"
    return {"pages": [{"name": page_name, "display_name": page_name, "visuals": visuals}]}


def shape_semantic_model(summary: dict) -> dict:
    tables_dict = summary.get("semantic_model_tables", {}) or {}
    tables = []
    for name, t in tables_dict.items():
        tables.append({
            "name": name,
            "is_hidden": False,
            "columns": [
                {
                    "name": c.get("name"),
                    "data_type": c.get("data_type", "string"),
                    "source_column": c.get("source_column", c.get("name")),
                    "is_hidden": bool(c.get("is_hidden", False)),
                }
                for c in t.get("columns", [])
            ],
            "measures": [
                {
                    "name": m.get("name"),
                    # tmdl_generator/main.py call this key "dax", not
                    # "expression" -- kept as "dax" here too since the
                    # frontend's normalizer already accepts either key.
                    "dax": m.get("dax", ""),
                    "is_hidden": False,
                    "description": "Needs human review" if m.get("needs_human_review") else None,
                }
                for m in t.get("measures", [])
            ],
            "partitions": [],  # not tracked per-table until export time (tmdl_generator builds these at export, not before)
        })
    return {
        "name": summary.get("report_name", "Semantic Model"),
        "tables": tables,
        # No relationship inference exists yet anywhere in the pipeline
        # (rule_mapper/build_semantic_model don't compute FK relationships
        # between tables) -- always empty until that's built.
        "relationships": [],
    }


def _shape_prompt_parameters(summary: dict) -> list:
    """Merge the bare prompt-parameter names with the resolved table/column
    each one maps to (via filter_to_powerbi_mappings), deduplicated by
    param name -- one Cognos prompt can appear as a repeated detailFilter
    across several queries (see main.py's `seen_filters` dedupe), but it
    should still surface once here."""
    by_param: dict = {}
    for m in summary.get("filter_to_powerbi_mappings", []) or []:
        if not m.get("mapped"):
            continue
        param = m.get("suggested_powerbi_parameter")
        if not param or param in by_param:
            continue
        by_param[param] = {
            "name": param,
            "type": "text",
            "table": m.get("table"),
            "column": m.get("column"),
            "required": True,
        }

    # Any bare name from parser.py's prompt_parameters that didn't resolve
    # to a table/column (e.g. a malformed filter expression) still gets
    # surfaced, just without a binding -- so the UI can show it as
    # "needs review" instead of silently dropping it.
    for name in summary.get("prompt_parameters", []) or []:
        if name not in by_param:
            by_param[name] = {"name": name, "type": "text", "table": None, "column": None, "required": True}

    return list(by_param.values())


def build_stages(meta: dict, summary: Optional[dict]) -> list:
    has_ai_key = bool(os.environ.get("AZURE_OPENAI_API_KEY"))
    report_generated = bool(meta.get("report_layout_override"))
    exported = bool(meta.get("exports"))
    summary = summary or {}

    return [
        {"stage": "upload", "status": "complete"},
        {"stage": "parse", "status": "complete" if summary.get("num_queries") is not None else "pending"},
        {"stage": "complexity", "status": "complete" if summary.get("complexity_summary") else "pending"},
        {"stage": "rule_mapping", "status": "complete" if summary.get("rule_based_items") is not None else "pending"},
        {
            "stage": "ai_mapping",
            "status": "complete" if summary.get("ai_generated_items") is not None else "pending",
            "detail": None if has_ai_key else "AZURE_OPENAI_API_KEY not set -- complex items were skipped, not AI-mapped",
        },
        {"stage": "semantic_model", "status": "complete" if summary.get("semantic_model_tables") else "pending"},
        {"stage": "report", "status": "complete" if report_generated else "pending"},
        {"stage": "export", "status": "complete" if exported else "pending"},
    ]


def shape_migration_summary(migration_id: str, meta: dict, summary: dict) -> dict:
    tables = summary.get("semantic_model_tables", {}) or {}
    total_measures = sum(len(t.get("measures", []) or []) for t in tables.values())
    visuals = summary.get("visuals", []) or []

    complexity = summary.get("complexity_summary", {}) or {}
    # complexity_scorer.py buckets into 5 levels; the frontend's UI only has
    # 4 (simple/moderate/complex/very_complex) -- moderate_complex folds
    # into "complex" here.
    complexity_breakdown = {
        "simple": complexity.get("simple", 0),
        "moderate": complexity.get("moderate", 0),
        "complex": complexity.get("moderate_complex", 0),
        "very_complex": complexity.get("complex", 0),
    }

    warnings = []
    for w in summary.get("parse_warnings", []) or []:
        warnings.append({"id": f"parse_{len(warnings)}", "severity": "warning", "message": w, "source": "parser"})
    for item in summary.get("ai_needs_human_review", []) or []:
        warnings.append({
            "id": f"ai_review_{len(warnings)}",
            "severity": "warning",
            "message": f"AI-mapped item needs human review: {item}",
            "source": "ai_fallback",
        })
    for item in summary.get("unmapped_items", []) or []:
        warnings.append({
            "id": f"unmapped_{len(warnings)}",
            "severity": "error",
            "message": f"Could not map: {item}",
            "source": "mapper",
        })

    return {
        "migration_id": migration_id,
        "report_name": summary.get("report_name", "Untitled report"),
        "package": summary.get("package", "\u2014"),
        "status": meta.get("status", "complete"),
        "total_queries": summary.get("num_queries", 0),
        "total_tables": len(tables),
        "total_measures": total_measures,
        "total_visuals": len(visuals),
        "rule_mapped": summary.get("rule_based_items", 0),
        "ai_mapped": summary.get("ai_generated_items", 0),
        "needs_review": len(summary.get("needs_review_items", []) or []),
        "complex_items": complexity_breakdown["complex"] + complexity_breakdown["very_complex"],
        "complexity_breakdown": complexity_breakdown,
        # NOTE: summary["prompt_parameters"] (from parser.py) is just a flat
        # list of bare names (e.g. ["Category", "Region", "Year"]) scraped
        # out of the raw ?pName? tokens -- it has no table/column binding,
        # so it's useless for actually building a Power BI filter/slicer.
        # main.py separately builds "filter_to_powerbi_mappings" (via
        # rule_mapper.map_filter_to_rls_or_parameter), which DOES carry the
        # resolved {table, column, suggested_powerbi_parameter} for each
        # prompted filter -- but that field was never being forwarded to
        # the frontend. Build the richer, deduplicated object list here so
        # the report-authoring canvas (fromCognos.ts) can turn each Cognos
        # prompt into an actual bound Slicer visual instead of the prompt
        # being dropped on the floor after parsing.
        "prompt_parameters": _shape_prompt_parameters(summary),
        "warnings": warnings,
        "stages": build_stages(meta, summary),
    }