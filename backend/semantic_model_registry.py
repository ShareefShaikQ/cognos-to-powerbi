"""
semantic_model_registry.py
THE fix for "one semantic model that works for every report coming from
Cognos." Without this, build_semantic_model.py only ever looked at ONE
report at a time and threw that context away -- migrate report 2, and you'd
get a second, disconnected semantic model with duplicate tables instead of
one growing, shared one.

HOW IT WORKS:
  - master_semantic_model.json on disk is the single source of truth,
    persisted ACROSS every migration run, not per-run.
  - Every time you migrate a report, its tables/columns/measures get
    MERGED into the master registry:
      - New table -> added.
      - Existing table, new column/measure -> added to that table.
      - Existing table, SAME-NAMED column/measure -> checked for
        conflicts (see below), not silently duplicated or overwritten.
  - build_semantic_model.py then generates the .bim from the CURRENT
    state of the master registry -- i.e. representing every report
    migrated so far, one shared model.

CONFLICT HANDLING (important, don't skip this): if two reports define a
measure with the SAME NAME but DIFFERENT DAX, that's a real business
question ("which 'Total Sales' definition is correct?"), not something to
silently pick one and hope. Conflicts are recorded and surfaced --
never silently overwritten.

KNOWN LIMITATION, WORTH KNOWING: two reports might reference the same real
underlying table under DIFFERENT Cognos namespace segment names (e.g. one
package calls it "Sales", another calls it "SalesTransactions" for the
same physical table). The automatic merge can't know these are the same
table -- it will create two separate tables. If your data team knows two
segments are really the same table, add a segment_overrides entry in
table_overrides.json mapping BOTH segment names to the SAME table name --
that's exactly the escape hatch that file exists for.
"""
import json
import os

MASTER_MODEL_PATH = os.path.join(os.path.dirname(__file__), "master_semantic_model.json")


def load_master_model() -> dict:
    if os.path.exists(MASTER_MODEL_PATH):
        with open(MASTER_MODEL_PATH) as f:
            return json.load(f)
    return {
        "tables": {},          # table_name -> {"columns": {...}, "measures": {...}}
        "reports_merged": [],  # audit trail: which reports contributed to this model
    }


def save_master_model(master: dict):
    with open(MASTER_MODEL_PATH, "w") as f:
        json.dump(master, f, indent=2)


def merge_report_into_master(master: dict, report_summary: dict) -> tuple:
    """Merge one report's semantic_model_tables into the master registry.
    Returns (updated_master, conflicts) -- conflicts is a list of dicts
    describing anything that needs a human decision, never auto-resolved."""
    conflicts = []
    report_name = report_summary.get("report_name", "UnknownReport")
    report_tables = report_summary.get("semantic_model_tables", {})

    for table_name, table_data in report_tables.items():
        master_table = master["tables"].setdefault(table_name, {"columns": {}, "measures": {}})

        for col in table_data.get("columns", []):
            existing = master_table["columns"].get(col["name"])
            if existing is None:
                master_table["columns"][col["name"]] = {
                    "source_column": col["source_column"],
                    "is_hidden": col.get("is_hidden", False),
                    "first_seen_in": report_name,
                }
            elif existing["source_column"] != col["source_column"]:
                conflicts.append({
                    "type": "column_source_mismatch",
                    "table": table_name,
                    "column": col["name"],
                    "existing_source": existing["source_column"],
                    "existing_from_report": existing["first_seen_in"],
                    "new_source": col["source_column"],
                    "new_from_report": report_name,
                    "resolution_needed": "confirm with data team which source column is correct",
                })
            else:
                # Same column, possibly re-merged (e.g. same report run
                # twice, or a schema fix applied after an earlier merge).
                # Reconcile is_hidden rather than leaving stale data: once
                # ANY report marks a column hidden (because it feeds a
                # measure), keep it hidden -- a raw column shouldn't
                # un-hide itself just because a later report happens to
                # reference it as a plain passthrough too.
                if col.get("is_hidden", False) and not existing.get("is_hidden", False):
                    existing["is_hidden"] = True

        for measure in table_data.get("measures", []):
            existing = master_table["measures"].get(measure["name"])
            if existing is None:
                master_table["measures"][measure["name"]] = {
                    "dax": measure["dax"],
                    "first_seen_in": report_name,
                    "needs_human_review": measure.get("needs_human_review", False),
                }
            elif existing["dax"] != measure["dax"]:
                conflicts.append({
                    "type": "measure_definition_mismatch",
                    "table": table_name,
                    "measure": measure["name"],
                    "existing_dax": existing["dax"],
                    "existing_from_report": existing["first_seen_in"],
                    "new_dax": measure["dax"],
                    "new_from_report": report_name,
                    "resolution_needed": (
                        "two reports define this measure differently -- "
                        "confirm with the business which definition is correct "
                        "before this goes to production. Kept the first one for now."
                    ),
                })
            # else: identical DAX from a different report -- expected, fine.

    if report_name not in master["reports_merged"]:
        master["reports_merged"].append(report_name)

    return master, conflicts


def master_model_to_flat_tables(master: dict) -> dict:
    """Convert the registry's dict-keyed-by-name storage back into the
    list-based shape build_semantic_model.py already knows how to consume."""
    flat = {}
    for table_name, table_data in master["tables"].items():
        flat[table_name] = {
            "columns": [
                {"name": name, "source_column": data["source_column"], "is_hidden": data.get("is_hidden", False)}
                for name, data in table_data["columns"].items()
            ],
            "measures": [
                {"name": name, "dax": data["dax"], "needs_human_review": data.get("needs_human_review", False)}
                for name, data in table_data["measures"].items()
            ],
        }
    return flat