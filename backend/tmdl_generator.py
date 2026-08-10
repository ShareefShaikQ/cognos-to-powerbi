"""
tmdl_generator.py
Step 10 of Phase 2: generates a real Power BI Project (.pbip) semantic
model -- TMDL format -- from migration_summary.json / the universal
semantic model registry.

HONESTY NOTE, same pattern as everything else tonight: I verified the
PBIP/TMDL folder structure and syntax against current Microsoft Learn
documentation (web search, done while building this), but this has NOT
been opened in a real Power BI Desktop instance -- I have no access to
one. Expect to debug this live: open the generated .pbip in Power BI
Desktop, and if it errors or will not open, paste me the exact error and
we fix it from real evidence, same as Cognos/Fabric/Azure OpenAI.

UPDATE (blob_storage.py / blob_config.json): partition M queries are no
longer generated from a fixed template. Each table asks BlobStorage
(blob_storage.py) for its real data source by name. blob_storage.py is
the only module that knows blob_config.json exists -- this generator
just calls blob_storage.get_blob_url(table_name) and gets back either a
URL or None. If a matching entry exists, the partition points at that
real Azure Blob Storage CSV via its SAS URL. If not, the table falls
back to PLACEHOLDER_PARTITION_M, same as before. This also means a SAS
renewal, or later automating uploads/SAS generation, only ever touches
blob_storage.py -- never this file.

Blob-backed partitions also add a Table.TransformColumnTypes step,
driven by the same column_type_hints.json this generator already loads
for the TMDL column definitions. Csv.Document returns every column as
text by default, so anything typed non-string in column_type_hints.json
(int64, double, decimal, dateTime, date, boolean) gets explicitly
converted; plain string columns are left alone since that's already
what Csv.Document gives you. Measure-only tables (the synthetic _RowID
column case) are skipped for type conversion since _RowID isn't a real
CSV column. _m_type_for() accepts both "dateTime" and "datetime" as
hint-file keys -- a casing mismatch there used to silently fall back to
"type text" with no error, which is how a real date column ended up
imported as plain text in Power BI Desktop (visible there as the ABC
icon) instead of raising anyone's attention.

UPDATE (derived Cognos date attributes -- Year_ / Month_ / etc.): some
TMDL columns have a `source_column` (e.g. "Year_", "Month_") that is NOT
a physical column in the source CSV -- the migrated M query has to
recompute it from a raw date column (assumed "OrderDate"). That logic
now lives in power_query_generator.py, not here. This module's only job
is TMDL generation; deciding how to compute a derived date attribute is
a data-transformation concern, and the list of attributes a report might
use (Quarter_, Week_, FiscalYear_, MonthName_, ...) will keep growing as
more Cognos reports get migrated -- that belongs in one rule table in a
dedicated module, not as accumulating special cases here.
build_blob_partition_m() calls power_query_generator.build_derived_columns()
after ChangeTypes and embeds whatever M steps it returns. Two things
this still requires getting right in THIS file:
  1. Table.TransformColumnTypes (ChangeTypes) must NOT try to convert
     any name in power_query_generator.DERIVED_COLUMN_NAMES, since those
     columns don't exist in the raw CSV yet -- they're typed directly
     via their own Table.AddColumn call instead (power_query_generator's
     job).
  2. Whatever derived steps get added must chain off whatever step
     actually ran before them (ChangeTypes if it ran, otherwise
     PromoteHeaders), not a hardcoded name -- a table with no other type
     conversions would otherwise reference a "ChangeTypes" step that was
     never written, and Power Query would fail on an unknown identifier.
Any source_column that looks derived (trailing "_") but has no rule in
power_query_generator.DATE_DERIVATION_RULES gets printed as a warning
here rather than silently left alone -- see generate_pbip_project's
caller output.

OUTPUT STRUCTURE (confirmed against Microsoft Learn + PBIP format docs):
    <ProjectName>.pbip                              (JSON pointer file)
    <ProjectName>.SemanticModel/
        definition.pbism                            (entry point, JSON)
        .platform                                   (metadata, JSON)
        definition/
            model.tmdl                              (top-level model settings)
            relationships.tmdl                       (empty for now -- see below)
            tables/
                <TableName>.tmdl                     (one file per table)

WHAT THIS DOES NOT GIVE YOU (same reasons as build_semantic_model.py):
  1. RELATIONSHIPS -- Cognos report XML does not carry this data.
     relationships.tmdl is written but intentionally empty.
  2. REAL DATA SOURCE -- each table's partition M query points at Azure
     Blob Storage only if that table has an entry in blob_config.json.
     Otherwise it's an honest placeholder. Same limitation as the .bim
     path, just now configuration-driven instead of hardcoded.
  3. The .Report/ folder (visuals, pages, layout) -- that's
     report_generator.py's job, not this one.

Run:
    python tmdl_generator.py output/migration_summary.json MyProject
    (or, for the merged universal model:)
    python tmdl_generator.py --universal MyProject
"""
import json
import os
import sys
import uuid
import re

from blob_storage import BlobStorage
import power_query_generator
BLOB_STORAGE = BlobStorage()

_TYPE_HINTS_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "column_type_hints.json")


def _load_type_hints() -> dict:
    if os.path.exists(_TYPE_HINTS_PATH):
        with open(_TYPE_HINTS_PATH) as f:
            return json.load(f)
    return {}


def _lineage_tag() -> str:
    return str(uuid.uuid4())


def _sanitize_tmdl_name(name: str) -> str:
    """TMDL object names with spaces/special chars need single quotes,
    e.g. table 'My Table'. Bare identifiers (no special chars) do not."""
    if re.match(r"^[A-Za-z_][A-Za-z0-9_]*$", name):
        return name
    return f"'{name}'"


PLACEHOLDER_PARTITION_M = (
    "\t\t\tlet\n"
    "\t\t\t    Source = \"REPLACE ME: point this at your real data source\"\n"
    "\t\t\tin\n"
    "\t\t\t    Source"
)

# TMDL/tabular dataType -> Power Query M type literal. Anything not listed
# here (or explicitly "string") is left alone, since Csv.Document already
# returns every column as text -- there's no need to spell out a redundant
# text->text conversion in the M query.
TMDL_TO_M_TYPE = {
    "int64": "Int64.Type",
    "double": "type number",
    "decimal": "Currency.Type",
    "dateTime": "type datetime",
    "datetime": "type datetime",  # tolerate lowercase in hand-edited column_type_hints.json
    "date": "type date",
    "boolean": "type logical",
}

def _m_type_for(tmdl_type: str) -> str:
    return TMDL_TO_M_TYPE.get(tmdl_type, "type text")


def build_blob_partition_m(
    blob_url: str,
    column_types: list | None = None,
    delimiter: str = ",",
    encoding: int = 65001,
    has_headers: bool = True,
    date_source_column: str = power_query_generator.DEFAULT_DATE_SOURCE_COLUMN,
) -> str:
    """
    Generates the Power Query M partition for a CSV stored in Azure Blob.

    Parameters
    ----------
    blob_url : str
        Azure Blob SAS URL.

    column_types : list[(column_name, tmdl_type)]
        Used to generate Table.TransformColumnTypes(). May include
        derived-only names (Year_, Month_) -- those are excluded from
        type conversion here and typed via Table.AddColumn instead, see
        power_query_generator.build_derived_columns(). If this table
        derives date attributes, the raw date column itself (e.g.
        "OrderDate") should also be present here even though it isn't a
        semantic-model column -- see the injection logic in
        generate_table_tmdl().

    delimiter : str
        CSV delimiter.

    encoding : int
        CSV encoding.

    has_headers : bool
        Whether the CSV contains headers.

    date_source_column : str
        Raw date column derived attributes are computed from. Defaults
        to power_query_generator.DEFAULT_DATE_SOURCE_COLUMN ("OrderDate")
        but is configurable per table (see blob_config.json's
        "dateSourceColumn"), since not every report names its date
        column the same thing.
    """

    # Derived attributes (Year_, Month_, ...) don't exist in the raw CSV
    # yet at this point in the query -- Table.TransformColumnTypes would
    # error trying to convert a column that hasn't been added. Which
    # names count as "derived" is power_query_generator's call, not this
    # function's -- it owns that rule table.
    change_types = [
        (name, dtype)
        for name, dtype in (column_types or [])
        if dtype != "string" and name not in power_query_generator.DERIVED_COLUMN_NAMES
    ]

    promote_headers = (
        "\t\t\t    PromoteHeaders =\n"
        "\t\t\t        Table.PromoteHeaders(\n"
        "\t\t\t            Source,\n"
        "\t\t\t            [PromoteAllScalars=true]\n"
        "\t\t\t        )"
    )

    if not has_headers:
        promote_headers = (
            "\t\t\t    PromoteHeaders = Source"
        )

    steps = [
        (
            "\t\t\t    Source =\n"
            "\t\t\t        Csv.Document(\n"
            f"\t\t\t            Web.Contents(\"{blob_url}\"),\n"
            "\t\t\t            [\n"
            f'\t\t\t                Delimiter="{delimiter}",\n'
            f"\t\t\t                Encoding={encoding},\n"
            "\t\t\t                QuoteStyle=QuoteStyle.Csv\n"
            "\t\t\t            ]\n"
            "\t\t\t        )"
        ),
        promote_headers,
    ]

    final_step = "PromoteHeaders"

    if change_types:

        type_entries = ",\n".join(
            f'\t\t\t                {{"{name}", {_m_type_for(dtype)}}}'
            for name, dtype in change_types
        )

        steps.append(
            "\t\t\t    ChangeTypes =\n"
            "\t\t\t        Table.TransformColumnTypes(\n"
            "\t\t\t            PromoteHeaders,\n"
            "\t\t\t            {\n"
            f"{type_entries}\n"
            "\t\t\t            }\n"
            "\t\t\t        )"
        )

        final_step = "ChangeTypes"

    # Derived Cognos date attributes (Year_, Month_, ...), if this table
    # declares them -- power_query_generator owns the rule table for
    # which names it knows how to compute and how. Chains off whatever
    # the real last step was.
    column_names = [name for name, _ in (column_types or [])]
    derived_steps, final_step, unsupported = power_query_generator.build_derived_columns(
        column_names, final_step, date_source_column=date_source_column
    )
    if derived_steps:
        steps.extend(derived_steps)
    if unsupported:
        print(
            "WARNING: column(s) " + ", ".join(unsupported) + " look like "
            "derived Cognos attributes (trailing '_') but have no rule in "
            "power_query_generator.DATE_DERIVATION_RULES -- left as a plain "
            "column with no derivation. Add a rule there if this needs "
            "computing from a date column, or confirm it's a genuine "
            "physical CSV column if not."
        )

    body = ",\n".join(steps)

    return (
        f"\t\t\tlet\n"
        f"{body}\n"
        f"\t\t\tin\n"
        f"\t\t\t    {final_step}"
    )

def generate_table_tmdl(table_name: str, table_data: dict, type_hints: dict) -> str:
    """One .tmdl file's worth of text for a single table -- columns,
    measures, and a partition, in TMDL's tab-indented block syntax."""
    lines = [f"table {_sanitize_tmdl_name(table_name)}", f"\tlineageTag: {_lineage_tag()}", ""]

    columns = table_data.get("columns", [])
    has_real_columns = bool(columns)
    if not columns and table_data.get("measures"):
        columns = [{"name": "_RowID", "source_column": "_RowID", "is_hidden": False}]

    # Fetched early (not just at partition-build time below) because the
    # per-table "dateSourceColumn" override, if any, is needed to decide
    # which raw date column to inject into column_types further down.
    table_config = BLOB_STORAGE.get_table_config(table_name)
    date_source_column = (
        table_config.get("dateSourceColumn", power_query_generator.DEFAULT_DATE_SOURCE_COLUMN)
        if table_config
        else power_query_generator.DEFAULT_DATE_SOURCE_COLUMN
    )

    column_types = []
    for col in columns:
        data_type = type_hints.get(col.get("source_column", col["name"]), type_hints.get(col["name"], "string"))
        if has_real_columns:
            column_types.append((col.get("source_column", col["name"]), data_type))
        lines.append(f"\tcolumn {_sanitize_tmdl_name(col['name'])}")
        lines.append(f"\t\tdataType: {data_type}")
        if col.get("is_hidden"):
            lines.append("\t\tisHidden")
        lines.append(f"\t\tlineageTag: {_lineage_tag()}")
        lines.append("\t\tsummarizeBy: none")
        lines.append(f"\t\tsourceColumn: {col.get('source_column', col['name'])}")
        lines.append("")

    # If this table has any known derived date attribute (Year_, Month_,
    # ...), the raw date column they're computed from needs typing in
    # Power Query even though it isn't a semantic-model column itself --
    # it's never in table_data["columns"], so column_types would
    # otherwise never mention it and Table.AddColumn's Date.From([...])
    # would run against untyped/text data with no ChangeTypes coverage.
    # Injected into column_types (Power Query typing) only -- this does
    # NOT add a TMDL column, so the semantic model is unaffected.
    source_columns = {name for name, _ in column_types}
    has_known_derived_column = any(
        col.get("source_column", col["name"]) in power_query_generator.DERIVED_COLUMN_NAMES
        for col in columns
    )
    if (
        has_known_derived_column
        and date_source_column not in source_columns
        and date_source_column in type_hints
    ):
        column_types.insert(0, (date_source_column, type_hints[date_source_column]))


# Get all column names (case-insensitive)
    column_names = {
        col["name"].strip().lower()
        for col in columns
    }

    for m in table_data.get("measures", []):

        measure_name = m["name"].strip()

        # Prevent duplicate column/measure names
        if measure_name.lower() in column_names:
            measure_name = f"Total {measure_name}"

        lines.append(
            f"\tmeasure {_sanitize_tmdl_name(measure_name)} = {m['dax']}"
        )

        lines.append(f"\t\tlineageTag: {_lineage_tag()}")

        if m.get("needs_human_review"):
            lines.append(
                '\t\tdescription: "AI-GENERATED -- needs human review before trusting in production"'
            )

        lines.append("")

    # --- partition: real blob source (via BlobStorage) first, placeholder
    # as fallback. This module no longer knows blob_config.json exists --
    # blob_storage.py is the single owner of that file. table_config was
    # already fetched above (needed there for date_source_column too).

    if table_config:

        # column_types (built above) already lists every TMDL column's
        # source_column, including derived-only ones like Year_/Month_,
        # plus the raw date column if derivation needs it (injected
        # above) -- build_blob_partition_m() knows how to separate
        # "convert this existing column's type" from "derive this
        # column that doesn't exist in the CSV yet", so nothing extra
        # needs to be passed here besides date_source_column.
        partition_m = build_blob_partition_m(
            blob_url=table_config["blobUrl"],
            column_types=column_types,
            delimiter=table_config.get("delimiter", ","),
            encoding=table_config.get("encoding", 65001),
            has_headers=table_config.get("hasHeaders", True),
            date_source_column=date_source_column,
        )

    else:

        partition_m = PLACEHOLDER_PARTITION_M

    lines.append(f"\tpartition {_sanitize_tmdl_name(table_name)} = m")
    lines.append("\t\tmode: import")
    lines.append("\t\tsource =")
    lines.append(partition_m)
    lines.append("")

    return "\n".join(lines)


def generate_model_tmdl(table_names: list) -> str:
    """Top-level model.tmdl -- lists which tables exist and basic model settings."""
    lines = [
        "model Model",
        "\tculture: en-US",
        "\tdefaultPowerBIDataSourceVersion: powerBI_V3",
        "\tsourceQueryCulture: en-US",
        "",
    ]
    for name in table_names:
        lines.append(f"ref table {_sanitize_tmdl_name(name)}")
    lines.append("")
    return "\n".join(lines)


def generate_pbip_project(migration_summary_or_flat_tables: dict, project_name: str, output_dir: str = "."):
    """Writes the full .pbip semantic-model-side project structure to disk."""
    if "semantic_model_tables" in migration_summary_or_flat_tables:
        tables_data = migration_summary_or_flat_tables["semantic_model_tables"]
    else:
        tables_data = migration_summary_or_flat_tables  # already flat {table_name: {...}}

    type_hints = _load_type_hints()

    project_root = os.path.join(output_dir, project_name)
    sm_folder = os.path.join(project_root, f"{project_name}.SemanticModel")
    definition_folder = os.path.join(sm_folder, "definition")
    tables_folder = os.path.join(definition_folder, "tables")
    os.makedirs(tables_folder, exist_ok=True)

    # Root .pbip pointer file
    pbip_path = os.path.join(project_root, f"{project_name}.pbip")
    with open(pbip_path, "w") as f:
        json.dump({
            "version": "1.0",
            "artifacts": [{"report": {"path": f"{project_name}.Report"}}],
            "settings": {"enableAutoRecovery": True},
        }, f, indent=2)

    # SemanticModel entry files
    with open(os.path.join(sm_folder, "definition.pbism"), "w") as f:
        json.dump({"version": "4.0", "settings": {}}, f, indent=2)

    with open(os.path.join(sm_folder, ".platform"), "w") as f:
        json.dump({
            "$schema": "https://developer.microsoft.com/json-schemas/fabric/gitIntegration/platformProperties/2.0.0/schema.json",
            "metadata": {"type": "SemanticModel", "displayName": project_name},
            "config": {"version": "2.0", "logicalId": str(uuid.uuid4())},
        }, f, indent=2)

    # model.tmdl
    with open(os.path.join(definition_folder, "model.tmdl"), "w") as f:
        f.write(generate_model_tmdl(list(tables_data.keys())))

    # relationships.tmdl -- intentionally EMPTY (not just comments -- Power
    # BI Desktop's TMDL parser rejects a file containing only // comments
    # with "InvalidLineType: Unexpected line type: Other!", confirmed by
    # live testing). A genuinely empty file is valid TMDL for "no
    # relationships yet"; the explanation belongs in this docstring and
    # in the exporter's printed output, not inside the file itself.
    with open(os.path.join(definition_folder, "relationships.tmdl"), "w") as f:
        f.write("")

    # One .tmdl file per table
    for table_name, table_data in tables_data.items():
        safe_filename = re.sub(r"[^A-Za-z0-9_]", "_", table_name) + ".tmdl"
        with open(os.path.join(tables_folder, safe_filename), "w") as f:
            f.write(generate_table_tmdl(table_name, table_data, type_hints))

    return project_root


if __name__ == "__main__":
    args = sys.argv[1:]
    use_universal = "--universal" in args
    if use_universal:
        args.remove("--universal")

    project_name = args[1] if len(args) > 1 else (args[0] if use_universal and args else "MigratedProject")

    if use_universal:
        from semantic_model_registry import load_master_model, master_model_to_flat_tables
        master = load_master_model()
        if not master["reports_merged"]:
            print("No reports merged yet in master_semantic_model.json -- run main.py + the merge step first.")
            sys.exit(1)
        flat_tables = master_model_to_flat_tables(master)
        source = {"semantic_model_tables": flat_tables}
        print(f"Using universal model covering {len(master['reports_merged'])} report(s): {master['reports_merged']}")
    else:
        summary_path = args[0] if args else "output/migration_summary.json"
        project_name = args[1] if len(args) > 1 else "MigratedProject"
        if not os.path.exists(summary_path):
            print(f"Not found: {summary_path}")
            sys.exit(1)
        with open(summary_path) as f:
            source = json.load(f)

    project_root = generate_pbip_project(source, project_name)

    print(f"\nWrote Power BI Project semantic model to: {project_root}/")
    print(f"  {project_name}.pbip")
    print(f"  {project_name}.SemanticModel/definition.pbism")
    print(f"  {project_name}.SemanticModel/.platform")
    print(f"  {project_name}.SemanticModel/definition/model.tmdl")
    print(f"  {project_name}.SemanticModel/definition/relationships.tmdl (empty)")
    print(f"  {project_name}.SemanticModel/definition/tables/*.tmdl")
    print("\nNOTE: There is no .Report/ folder yet -- Power BI Desktop needs one to")
    print("open a .pbip fully. report_generator.py (next step) builds that.")
    print("This semantic-model-only output can still be inspected as text now,")
    print("or opened directly via Tabular Editor's TMDL folder support.")
    print("\nData sources: tables listed in blob_config.json point at real Azure")
    print("Blob Storage CSVs. Any table not in blob_config.json still gets the")
    print("placeholder partition -- add it to blob_config.json when its blob is ready.")