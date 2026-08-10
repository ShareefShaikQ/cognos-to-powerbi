"""
build_semantic_model.py
Takes a migration_summary.json (produced by main.py) and generates a real
Power BI semantic model definition -- a Model.bim file, which is standard
TMSL (Tabular Model Scripting Language) JSON. This is the actual format
Power BI's engine, Tabular Editor, and the XMLA endpoint all understand --
not a made-up format.

WHAT THIS GIVES YOU: tables, columns, and measures (with real DAX),
correctly grouped and named consistently (thanks to table_mapping.py).

WHAT THIS DOES NOT GIVE YOU (and why):
  1. RELATIONSHIPS -- Cognos report XML does not carry table relationship
     definitions; those live in the Cognos Framework Manager package/data
     model, which is a different artifact than what parser.py reads. The
     "relationships" array below is intentionally left empty with a
     placeholder comment rather than guessed -- add these yourself in
     Tabular Editor once you know the real foreign keys, or tell me the
     package's model structure and I can extend the parser to read it.
  2. DATA SOURCE CONNECTIONS -- each table's "partition" is a placeholder
     M query. You (or your data team) need to point it at wherever this
     data actually lives (SQL Server, the same Cognos data mart via
     ODBC/OLEDB, a data warehouse, etc.) -- I don't know your real
     connection string and won't fabricate one.

HOW TO USE THE OUTPUT:
  1. Install Tabular Editor (free): https://tabulareditor.com/
  2. File -> Open -> From File... -> select the generated .bim
  3. Fill in each table's partition M query with your real data source
  4. Add relationships between tables (Model menu -> new relationship)
  5. File -> Save (deploys to your Fabric/Premium workspace if connected,
     or File -> Save Model.bim to keep working on it locally)

Run:
    python build_semantic_model.py output/migration_summary.json
"""
import json
import sys
import os

import os

# Loaded once at import time if present -- see infer_column_types.py.
# Falls back to "string" for any column not in the hints (safe default,
# just means that one column wasn't in your sample data).
_TYPE_HINTS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "column_type_hints.json")


def _load_type_hints() -> dict:
    if os.path.exists(_TYPE_HINTS_PATH):
        with open(_TYPE_HINTS_PATH) as f:
            return json.load(f)
    return {}


BLOB_PARTITION_TEMPLATE = (
    "let\n"
    "    // REPLACE these 3 values with your real Blob Storage details:\n"
    "    BlobAccountUrl = \"https://<your-storage-account>.blob.core.windows.net\",\n"
    "    Container = \"<your-container-name>\",\n"
    "    FileName = \"{table_name}.csv\",\n"
    "    Source = Csv.Document(\n"
    "        Web.Contents(BlobAccountUrl & \"/\" & Container & \"/\" & FileName),\n"
    "        [Delimiter=\",\", Columns={num_columns}, Encoding=65001, QuoteStyle=QuoteStyle.Csv]\n"
    "    ),\n"
    "    PromotedHeaders = Table.PromoteHeaders(Source, [PromoteAllScalars=true])\n"
    "in\n"
    "    PromotedHeaders"
)

PLACEHOLDER_PARTITION_QUERY = (
    "let\n"
    "    Source = \"REPLACE ME: point this at your real data source "
    "(SQL Server, Cognos data mart via ODBC, warehouse, etc.) -- "
    "this is a placeholder, not a working connection\"\n"
    "in\n"
    "    Source"
)


def build_table_definition(table_name: str, table_data: dict) -> dict:
    type_hints = _load_type_hints()
    columns = [
        {
            "name": col["name"],
            # Real type from your data sample if we have it (see
            # infer_column_types.py), otherwise "string" as a safe
            # fallback -- NOT a silent guess presented as fact.
            "dataType": type_hints.get(col["source_column"], type_hints.get(col["name"], "string")),
            "sourceColumn": col["source_column"],
            **({"isHidden": True} if col.get("is_hidden") else {}),
        }
        for col in table_data.get("columns", [])
    ]

    # Every table needs at least one column for Power BI to treat it as
    # valid -- fact tables with only measures still need a key/id column.
    # Flag this rather than silently producing an invalid model.
    if not columns and table_data.get("measures"):
        columns.append({
            "name": "_RowID (PLACEHOLDER -- add a real key column)",
            "dataType": "int64",
            "sourceColumn": "_RowID",
        })

# Get all existing column names
    column_names = {
        col["name"].strip().lower()
        for col in table_data.get("columns", [])
    }

    measures = []

    for m in table_data.get("measures", []):

        original_name = m["name"].strip()

        # Prevent duplicate Column + Measure names
        if original_name.lower() in column_names:
            measure_name = f"Total {original_name}"
        else:
            measure_name = original_name

        measure = {
            "name": measure_name,
            "expression": m["dax"],
        }

        if m.get("needs_human_review"):
            measure["description"] = (
                "AI-GENERATED -- needs human review before trusting in production"
            )

        measures.append(measure)

    # Real Blob Storage-targeted M query (matches your stated plan of
    # storing the dataset as CSV in Blob) if we have real columns to build
    # it from, otherwise the honest placeholder.
    if columns and not any("PLACEHOLDER" in c["name"] for c in columns):
        partition_query = BLOB_PARTITION_TEMPLATE.format(table_name=table_name, num_columns=len(columns))
    else:
        partition_query = PLACEHOLDER_PARTITION_QUERY

    return {
        "name": table_name,
        "columns": columns,
        "measures": measures,
        "partitions": [
            {
                "name": f"{table_name}-Partition",
                "mode": "import",
                "source": {
                    "type": "m",
                    "expression": partition_query,
                },
            }
        ],
    }


def build_semantic_model(migration_summary: dict) -> dict:
    tables_data = migration_summary.get("semantic_model_tables", {})
    tables = [build_table_definition(name, data) for name, data in tables_data.items()]

    return {
        "name": migration_summary.get("report_name", "MigratedModel").replace(" ", "_"),
        "compatibilityLevel": 1567,  # standard for current Power BI/Fabric semantic models
        "model": {
            "culture": "en-US",
            "tables": tables,
            "relationships": [],  # INTENTIONALLY EMPTY -- see module docstring.
                                   # Cognos report XML doesn't carry this data.
            "annotations": [
                {"name": "GeneratedBy", "value": "Cognos-to-PowerBI migration engine (POC)"},
                {"name": "SourceReport", "value": migration_summary.get("report_name", "")},
                {"name": "RelationshipsStatus", "value": "NOT POPULATED -- add manually in Tabular Editor, "
                                                          "source report XML has no relationship metadata"},
                {"name": "DataSourceStatus", "value": "NOT CONNECTED -- each table partition is a placeholder, "
                                                       "point at your real data source before deploying"},
            ],
        },
    }


if __name__ == "__main__":
    from semantic_model_registry import (
        load_master_model, save_master_model, merge_report_into_master, master_model_to_flat_tables
    )

    summary_path = sys.argv[1] if len(sys.argv) > 1 else "output/migration_summary.json"
    if not os.path.exists(summary_path):
        print(f"Not found: {summary_path}. Run main.py first to generate it.")
        sys.exit(1)

    with open(summary_path) as f:
        report_summary = json.load(f)

    print(f"[1/3] Merging '{report_summary.get('report_name')}' into master_semantic_model.json...")
    master = load_master_model()
    already_had_reports = list(master["reports_merged"])
    master, conflicts = merge_report_into_master(master, report_summary)
    save_master_model(master)

    if report_summary.get("report_name") in already_had_reports:
        print("      (this report was already merged before -- re-merging is safe, just updates matching entries)")
    print(f"      Master model now covers {len(master['reports_merged'])} report(s): {master['reports_merged']}")

    if conflicts:
        print(f"\n      !! {len(conflicts)} CONFLICT(S) found -- these need a human decision, not auto-resolved:")
        for c in conflicts:
            print(f"         - [{c['type']}] {c['table']}.{c.get('column') or c.get('measure')}: "
                  f"'{c['existing_from_report']}' vs '{c['new_from_report']}' disagree")
        conflicts_path = "master_semantic_model_conflicts.json"
        with open(conflicts_path, "w") as f:
            json.dump(conflicts, f, indent=2)
        print(f"      Full details written to {conflicts_path}")
    else:
        print("      No conflicts.")

    print("\n[2/3] Building semantic model from the FULL merged registry "
          f"(all {len(master['reports_merged'])} report(s), not just this one)...")
    flat_tables = master_model_to_flat_tables(master)
    combined_summary = {
        "report_name": "Universal_Semantic_Model",
        "semantic_model_tables": flat_tables,
    }
    model = build_semantic_model(combined_summary)

    output_path = "master_semantic_model.bim"
    with open(output_path, "w") as f:
        json.dump(model, f, indent=2)

    print(f"[3/3] Wrote {output_path}")
    num_tables = len(model["model"]["tables"])
    num_measures = sum(len(t["measures"]) for t in model["model"]["tables"])
    num_columns = sum(len(t["columns"]) for t in model["model"]["tables"])
    print(f"      {num_tables} table(s), {num_columns} column(s), {num_measures} measure(s) -- "
          f"covering every report merged so far")
    print("      Relationships: NOT populated (see file annotations + module docstring for why)")
    print("      Data sources: placeholder queries -- must be filled in before deploying")
    print("      This ONE file is what every migrated report's Power BI visuals should point at.")