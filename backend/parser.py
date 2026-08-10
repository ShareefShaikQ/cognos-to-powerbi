"""
parser.py
Step 7-9 of the pipeline: Parse Cognos report XML -> extract metadata ->
build the standardized intermediate JSON model.

v2: Updated against a REAL Cognos Report Studio export
(Sales_Report_3.xml). Real exports differ from naive assumptions in three
important ways this version now handles:
  1. Namespaced XML (xmlns="http://developer.cognos.com/schemas/report/...")
  2. Multiple <query> blocks per report (one report can drive several
     data stores / visuals), not just one
  3. Prompt parameters appear inline in filters as ?pName? rather than
     a #prompt('Name','type')# macro -- both styles are now detected

It also now flags malformed field references (broken bracket nesting)
instead of silently parsing garbage -- real report authors' typos happen,
and step 15 (validation) needs to know about them, not guess past them.

v3: Data items now also carry a `source_column` derived from the last
bracketed token in their expression (e.g. "[C].[C_Sales_DM].[SalesData]."
"[Year_]" -> "Year_"). This is the true underlying column name in the
source model, which can differ from the friendly `name` Cognos assigns
to the data item (e.g. name="Year" but the real column is "Year_").
Downstream steps (e.g. Power BI column generation) should bind
sourceColumn to this value instead of assuming it always matches `name`.
"""
import xml.etree.ElementTree as ET
import re
from visual_parser import parse_visuals
from layout_parser import parse_layout


COGNOS_NS = "http://developer.cognos.com/schemas/report"


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[-1] if "}" in tag else tag


def _local_findall(elem, path):
    """Namespace-agnostic findall: strips '{ns}' from every tag before matching."""
    results = []
    for child in elem.iter():
        pass
    return results


def _iter_local(elem, tag_name):
    """Yield descendants of elem whose local (namespace-stripped) tag matches tag_name."""
    for child in elem.iter():
        if _strip_ns(child.tag) == tag_name:
            yield child


def _direct_children_local(elem, tag_name):
    return [c for c in elem if _strip_ns(c.tag) == tag_name]


def _clean_text(text):
    return re.sub(r"\s+", " ", (text or "").strip())


def _check_malformed_expression(expression: str) -> bool:
    """Bracket-balance check. Real Cognos exports occasionally contain
    corrupted/truncated field references (seen in Sales_Report_3.xml,
    Query3 -> 'Year' data item)."""
    return expression.count("[") != expression.count("]")


def _check_suspicious_plain_column(aggregate: str, expression: str) -> bool:
    """A data item with aggregate='none' should just be a bare field
    reference like [A].[B].[C]. If it contains a comparison operator or an
    unterminated prompt token (?pX with no closing ?), that's a filter
    condition leaking into the wrong place -- seen in Sales_Report_3.xml,
    Query1 -> 'Region' data item ('...[Region] = ?pRegion', missing the
    closing '?' too). This would silently produce a broken Power BI column
    if migrated as-is, so it needs a human, not the rule engine."""
    if aggregate != "none":
        return False
    has_operator = bool(re.search(r"[=<>]", expression))
    has_unterminated_prompt = bool(re.search(r"\?p\w+(?!\?)$", expression.strip()))
    return has_operator or has_unterminated_prompt


def _extract_source_column(expression: str):
    """Derive the real source column from a Cognos field-reference
    expression by taking the last bracketed token.

    e.g. "[C].[C_Sales_DM].[SalesData].[Year_]" -> "Year_"

    This preserves the true underlying column name even when it differs
    from the friendly `name` Cognos assigns to the data item (for
    example name="Year" but the actual source column is "Year_").

    Returns None if no bracketed token can be found (e.g. malformed or
    non-bracket expressions), so callers can fall back to `name`.
    """
    tokens = re.findall(r"\[([^\[\]]+)\]", expression or "")
    return tokens[-1] if tokens else None


def parse_cognos_xml(xml_path: str) -> dict:
    tree = ET.parse(xml_path)
    root = tree.getroot()

    # reportName lives as its own element in real exports; fall back to
    # the root's name attribute (synthetic sample style) if absent.
    report_name_el = next(_iter_local(root, "reportName"), None)
    report_name = (report_name_el.text.strip() if report_name_el is not None and report_name_el.text
                   else root.attrib.get("name", "UnknownReport"))

    # modelPath / package: real exports embed this in <modelPath>, not a
    # simple attribute.
    model_path_el = next(_iter_local(root, "modelPath"), None)
    package = model_path_el.text.strip() if model_path_el is not None and model_path_el.text else root.attrib.get("package", "UnknownPackage")

    queries_out = []
    parse_warnings = []

    for query_el in _iter_local(root, "query"):
        query_name = query_el.attrib.get("name", "UnnamedQuery")

        data_items = []
        # Real Cognos Report Studio exports wrap dataItems in <selection>.
        # The earlier synthetic sample (and possibly other export tools)
        # put them directly under <dataItems>. Support both rather than
        # assuming one.
        container_el = next(iter(_direct_children_local(query_el, "selection")), None)
        if container_el is None:
            container_el = next(iter(_direct_children_local(query_el, "dataItems")), None)

        if container_el is not None:
            for item in _direct_children_local(container_el, "dataItem"):
                name = item.attrib.get("name")
                aggregate = item.attrib.get("aggregate", "none")
                expr_el = next(iter(_direct_children_local(item, "expression")), None)
                expression = _clean_text(expr_el.text) if expr_el is not None else ""

                malformed = _check_malformed_expression(expression)
                if malformed:
                    parse_warnings.append(
                        f"Query '{query_name}' data item '{name}': malformed field "
                        f"reference (unbalanced brackets) -- needs manual review "
                        f"before mapping. Raw: {expression}"
                    )

                suspicious = _check_suspicious_plain_column(aggregate, expression)
                if suspicious:
                    parse_warnings.append(
                        f"Query '{query_name}' data item '{name}': looks like a filter "
                        f"condition leaked into a plain column expression -- needs "
                        f"manual review before mapping. Raw: {expression}"
                    )

                # Derive the real underlying source column from the last
                # bracketed token in the expression (e.g. "[C].[C_Sales_DM]."
                # "[SalesData].[Year_]" -> "Year_"). Fall back to `name` if
                # the expression has no bracketed tokens to pull from, so
                # downstream steps always have something to bind to.
                source_column = _extract_source_column(expression) or name

                data_items.append({
                    "name": name,
                    "source_column": source_column,
                    "aggregate": aggregate,
                    "expression": expression,
                    "malformed": malformed or suspicious,
                })

        filters = []
        # Real exports: <detailFilters><detailFilter><filterExpression>text</filterExpression>
        # Synthetic sample: <filters><filter>text</filter></filters>
        for filter_expr_el in _iter_local(query_el, "filterExpression"):
            filters.append(_clean_text(filter_expr_el.text))
        if not filters:
            filters_container = next(iter(_direct_children_local(query_el, "filters")), None)
            if filters_container is not None:
                for f in _direct_children_local(filters_container, "filter"):
                    filters.append(_clean_text(f.text))

        queries_out.append({
            "query_name": query_name,
            "data_items": data_items,
            "filters": filters,
        })

    # Prompt parameters: real exports don't declare a <parameters> block --
    # prompts just show up inline in filters as ?pName?. Extract them here
    # so downstream steps know what Power BI parameters/RLS to create.
    prompt_params = set()
    for q in queries_out:
        for f in q["filters"]:
            prompt_params.update(re.findall(r"\?p?(\w+)\?", f))

    visuals = parse_visuals(xml_path)
    layout = parse_layout(xml_path)
    intermediate_model = {

        "report_name": report_name,

        "package": package,

        "queries": queries_out,

        "prompt_parameters": sorted(prompt_params),

        "parse_warnings": parse_warnings,

        "visuals": visuals,
        "layout": layout
    }
    
    return intermediate_model


if __name__ == "__main__":
    import sys
    import json
    path = sys.argv[1] if len(sys.argv) > 1 else "sample_reports/sales_summary_report.xml"
    model = parse_cognos_xml(path)
    print(json.dumps(model, indent=2))