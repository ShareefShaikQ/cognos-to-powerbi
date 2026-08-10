"""
table_mapping.py
Single source of truth for Cognos-expression -> Power BI table name.

v2 REDESIGN: the first version used a hardcoded keyword list
(FACT_SEGMENT_HINTS = {"sales", "orders", ...}) to guess fact vs
dimension. That only works for sales-shaped reports and silently breaks
on an HR report, a finance report, an inventory report -- anything with
different domain vocabulary. That's the wrong kind of "smart".

WHAT'S DYNAMIC NOW: table classification is derived from the STRUCTURE
of whatever report is actually parsed, not from domain keywords:

  1. Every Cognos field expression already carries its own namespace
     segment (e.g. [Pkg].[Sales].[Amount] -> segment 'Sales',
     [Pkg].[Employee].[Name] -> segment 'Employee'). We use THAT name
     directly as the table name -- we don't rename it to something we
     invented.
  2. To decide the Fact_/Dim_ prefix, we look at the aggregate types
     Cognos itself assigned to every item under that segment, for THIS
     report: if any item in a segment is a measure (aggregate != 'none'),
     that segment behaves like a fact table. If every item under a
     segment is a plain attribute (aggregate == 'none'), it behaves like
     a dimension table. This works identically whether the report is
     about sales, headcount, or warehouse inventory -- it never looks at
     what the segment is literally called.

table_overrides.json remains as a genuine escape hatch for the cases this
heuristic gets wrong (it will, sometimes) -- but it now starts EMPTY, not
pre-filled with guesses from one report.
"""
import json
import os
import re
from collections import defaultdict

OVERRIDES_PATH = os.path.join(os.path.dirname(__file__), "table_overrides.json")


def _load_overrides() -> dict:
    if os.path.exists(OVERRIDES_PATH):
        with open(OVERRIDES_PATH) as f:
            return json.load(f)
    return {"default_fact_table": "Fact_Unknown", "column_overrides": {}, "segment_overrides": {}}


def _extract_segment(expression: str):
    """Second-to-last bracket group = the Cognos namespace segment,
    e.g. [Pkg].[Sales].[Amount] -> 'Sales'. Report-agnostic: whatever
    the source report calls its tables, this reads that name back out."""
    brackets = re.findall(r"\[([^\]]+)\]", expression)
    return brackets[-2] if len(brackets) >= 2 else None


def build_segment_table_map(all_data_items: list) -> dict:
    """Run ONCE per report/query over every data item (not just the ones
    being mapped right now) to classify each namespace segment as fact-like
    or dimension-like, purely from the aggregate types actually present in
    THIS report -- no hardcoded domain vocabulary involved.

    Returns {segment_name: table_name}, e.g. {'Sales': 'Fact_Sales',
    'Geography': 'Dim_Geography'} for a sales report, or equally
    {'Payroll': 'Fact_Payroll', 'Employee': 'Dim_Employee'} for an HR
    report -- same code, different report, correct either way.
    """
    overrides = _load_overrides()
    segment_aggregates = defaultdict(list)

    for item in all_data_items:
        segment = _extract_segment(item.get("expression", ""))
        if segment:
            segment_aggregates[segment].append(item.get("aggregate", "none"))

    segment_table_map = {}
    for segment, aggregates in segment_aggregates.items():
        if segment in overrides.get("segment_overrides", {}):
            segment_table_map[segment] = overrides["segment_overrides"][segment]
            continue
        has_measures = any(agg != "none" for agg in aggregates)
        prefix = "Fact" if has_measures else "Dim"
        clean_segment = segment.replace(" ", "_")
        segment_table_map[segment] = f"{prefix}_{clean_segment}"

    return segment_table_map


def infer_table_name(expression: str, item_name: str, segment_table_map: dict) -> str:
    """Look up the table name for a single item using the map already
    built (once) for this report by build_segment_table_map()."""
    overrides = _load_overrides()

    if item_name in overrides.get("column_overrides", {}):
        return overrides["column_overrides"][item_name]

    segment = _extract_segment(expression)
    if segment and segment in segment_table_map:
        return segment_table_map[segment]

    return overrides.get("default_fact_table", "Fact_Unknown")


def known_table_context(items: list) -> dict:
    """Given a list of data items (name + expression + aggregate), return
    {item_name: table_name}. Builds its own segment classification from
    exactly this item set -- so it's always self-consistent with whatever
    report/query is passed in, no matter the domain."""
    segment_table_map = build_segment_table_map(items)
    return {
        item["name"]: infer_table_name(item["expression"], item["name"], segment_table_map)
        for item in items
    }