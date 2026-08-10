"""
report_generator.py
Step 11+ of Phase 2: generates the .Report/ side of a Power BI Project
(.pbip) -- PBIR format -- from the visuals/layout data extracted by
visual_parser.py and layout_parser.py.

HONESTY NOTE -- read this before trusting the output: PBIR's folder shape
(definition.pbir, report.json, pages/<id>/page.json,
pages/<id>/visuals/<id>/visual.json) is confirmed against current
Microsoft documentation. The EXACT property schema inside each visual.json
(dataRoles, projections, position keys) is NOT something I could verify
byte-for-byte from documentation alone -- Microsoft's PBIR schemas are
detailed JSON Schema files I don't have direct access to render/validate
against here. This is the least-verified generator built tonight.
Expect real debugging: open the generated .pbip in Power BI Desktop
(enable "Store reports using enhanced metadata format (PBIR)" under
Options > Preview features first), and if a page or visual won't render,
paste me the exact error -- we fix it from real evidence, not more
guessing.

Run:
    python report_generator.py output/migration_summary.json MyProject
"""
import json
import os
import sys
import uuid
import re


def _new_id() -> str:
    return str(uuid.uuid4())


def _safe_folder_name(name: str) -> str:
    return re.sub(r"[^A-Za-z0-9_\-]", "_", name) or "Unnamed"


VISUAL_TYPE_MAP = {
    "clusteredColumn": "clusteredColumnChart",
    "clusteredColumnChart": "clusteredColumnChart",
    "bar": "barChart",
    "clusteredBar": "clusteredBarChart",
    "pie": "pieChart",
    "line": "lineChart",
    "table": "tableEx",
}


def _map_visual_type(cognos_chart_type: str) -> str:
    return VISUAL_TYPE_MAP.get(cognos_chart_type, "tableEx")


def _field_ref(table_name: str, field_name: str, measure_names: set) -> dict:
    """A single field-well entry. Every real PBIR example wraps queryRef in
    a 'field' object with Expression/SourceRef/Entity + Property -- Desktop
    apparently needs this to actually resolve and render the visual; a bare
    queryRef string (what this used to emit) gets silently dropped instead
    of erroring, which is why the canvas came back completely empty rather
    than showing broken visuals. Measures and columns use different field
    kinds ('Measure' vs 'Column'), decided by whether field_name is a
    defined DAX measure on this table."""
    kind = "Measure" if field_name in measure_names else "Column"
    return {
        "field": {
            kind: {
                "Expression": {"SourceRef": {"Entity": table_name}},
                "Property": field_name,
            }
        },
        "queryRef": f"{table_name}.{field_name}",
        "nativeQueryRef": field_name,
    }


def _build_visual_json(visual: dict, table_context: dict, semantic_tables: dict = None) -> dict:
    """Best-effort visual.json. Structurally plausible based on documented
    PBIR concepts (position, visual type, field wells) and cross-checked
    against several real, working PBIR examples (see _field_ref)."""
    visual_type = _map_visual_type(visual.get("chart_type", "table"))
    query_name = visual.get("query")
    table_name = table_context.get(query_name, table_context.get("default", "Fact_Unknown"))

    semantic_tables = semantic_tables or {}
    measure_names = {m.get("name") for m in semantic_tables.get(table_name, {}).get("measures", []) if m.get("name")}

    fields = visual.get("fields", {})
    projections = {}
    if fields.get("category"):
        projections["Category"] = [_field_ref(table_name, c, measure_names) for c in fields["category"]]
    if fields.get("values"):
        projections["Y"] = [_field_ref(table_name, v, measure_names) for v in fields["values"]]
    if fields.get("series"):
        projections["Series"] = [_field_ref(table_name, s, measure_names) for s in fields["series"]]

    # Table-type visuals (from Cognos <list>) use a flat column projection
    if visual.get("visual_type") == "table":
        projections = {"Values": [_field_ref(table_name, c, measure_names) for c in visual.get("columns", [])]}

    return {
        "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/visualContainer/1.4.0/schema.json",
        "name": visual.get("id", _new_id()),
        "position": {
            "x": 0, "y": 0, "z": 0,
            "width": 400, "height": 300,
            "tabOrder": 0,
        },
        "visual": {
            "visualType": visual_type,
            "query": {"queryState": {slot: {"projections": proj} for slot, proj in projections.items()}},
            "title": {"text": visual.get("title") or visual.get("name") or "Untitled"},
        },
    }


def generate_report_project(migration_summary: dict, project_name: str, output_dir: str = ".") -> str:
    visuals = migration_summary.get("visuals", [])
    layout = migration_summary.get("layout", {})
    semantic_tables = migration_summary.get("semantic_model_tables", {})

    # crude query->table lookup: which table each Cognos query's fields belong to
    table_context = {}
    for table_name, table_data in semantic_tables.items():
        for col in table_data.get("columns", []):
            table_context.setdefault("default", table_name)

    project_root = os.path.join(output_dir, project_name)
    report_folder = os.path.join(project_root, f"{project_name}.Report")
    definition_folder = os.path.join(report_folder, "definition")
    pages_folder = os.path.join(definition_folder, "pages")
    os.makedirs(pages_folder, exist_ok=True)

    # .Report/definition.pbir -- entry point, links to the semantic model
    with open(os.path.join(report_folder, "definition.pbir"), "w") as f:
        json.dump({
            "version": "1.0",
            "datasetReference": {
                "byPath": {"path": f"../{project_name}.SemanticModel"}
            },
        }, f, indent=2)

    with open(os.path.join(report_folder, ".platform"), "w") as f:
        json.dump({
            "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
            "metadata": {"type": "Report", "displayName": project_name},
            "config": {"version": "2.0", "logicalId": _new_id()},
        }, f, indent=2)

    with open(os.path.join(definition_folder, "version.json"), "w") as f:
        json.dump({"version": "5.0"}, f, indent=2)

    with open(os.path.join(definition_folder, "report.json"), "w") as f:
        json.dump({
            "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/report/1.0.0/schema.json",
            "layoutOptimization": "None",
        }, f, indent=2)

    # One page per Cognos page found by layout_parser.py; if none, make
    # a single default page so visuals still have somewhere to live.
    pages = layout.get("pages") or [{"page_name": "Page1", "containers": []}]
    page_order = []

    for page in pages:
        page_id = _new_id()
        page_order.append(page_id)
        page_folder = os.path.join(pages_folder, page_id)
        visuals_folder = os.path.join(page_folder, "visuals")
        os.makedirs(visuals_folder, exist_ok=True)

        with open(os.path.join(page_folder, "page.json"), "w") as f:
            json.dump({
                "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/page/1.4.0/schema.json",
                "name": page_id,
                "displayName": page.get("page_name", "Page1"),
                "width": 1280,
                "height": 720,
            }, f, indent=2)

        # Place every extracted visual onto this page. (Precise per-page
        # assignment from layout containers is a further refinement --
        # tonight, all visuals land on the first/only page, correct for
        # the single-page reports tested against.)
        for i, visual in enumerate(visuals):
            visual_id = _new_id()
            visual_folder = os.path.join(visuals_folder, visual_id)
            os.makedirs(visual_folder, exist_ok=True)
            visual_json = _build_visual_json(visual, table_context, semantic_tables)
            visual_json["name"] = visual_id

            # Stagger into a simple grid instead of stacking every visual
            # at (0,0) -- without this they'd all render on top of each
            # other. 2 columns, 320px tall rows -- rough but non-overlapping.
            col, row = i % 2, i // 2
            visual_json["position"]["x"] = col * 420
            visual_json["position"]["y"] = row * 320
            visual_json["position"]["tabOrder"] = i

            with open(os.path.join(visual_folder, "visual.json"), "w") as f:
                json.dump(visual_json, f, indent=2)

    with open(os.path.join(pages_folder, "pages.json"), "w") as f:
        json.dump({
            "$schema": "https://developer.microsoft.com/json-schemas/fabric/item/report/definition/pagesMetadata/1.0.0/schema.json",
            "pageOrder": page_order,
            "activePageName": page_order[0] if page_order else None,
        }, f, indent=2)

    return project_root


if __name__ == "__main__":
    summary_path = sys.argv[1] if len(sys.argv) > 1 else "output/migration_summary.json"
    project_name = sys.argv[2] if len(sys.argv) > 2 else "MigratedProject"

    if not os.path.exists(summary_path):
        print(f"Not found: {summary_path}")
        sys.exit(1)

    with open(summary_path) as f:
        summary = json.load(f)

    root = generate_report_project(summary, project_name)
    print(f"Wrote .Report/ folder to: {root}/{project_name}.Report/")
    print(f"  {len(summary.get('visuals', []))} visual(s) placed")
    print(f"  {len(summary.get('layout', {}).get('pages', [])) or 1} page(s)")
    print("\nUNVERIFIED against real Power BI Desktop -- see module docstring.")
    print("Combine with tmdl_generator.py's output to get a complete .pbip project.")