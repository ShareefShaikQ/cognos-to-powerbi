"""
exporter.py
Combines tmdl_generator.py (semantic model) + report_generator.py
(report/visuals/layout) into ONE complete .pbip project folder.

Run:
    python exporter.py output/migration_summary.json MyProject
    python exporter.py --universal MyProject   (uses the merged universal model)
"""
import json
import os
import sys

from tmdl_generator import generate_pbip_project
from report_generator import generate_report_project


def export_full_project(migration_summary: dict, project_name: str, output_dir: str = "."):
    print(f"[1/2] Generating semantic model (TMDL)...")
    sm_root = generate_pbip_project(migration_summary, project_name, output_dir)

    print(f"[2/2] Generating report (PBIR)...")
    report_root = generate_report_project(migration_summary, project_name, output_dir)

    return sm_root


if __name__ == "__main__":
    args = sys.argv[1:]
    use_universal = "--universal" in args
    if use_universal:
        args.remove("--universal")

    if use_universal:
        from semantic_model_registry import load_master_model, master_model_to_flat_tables
        master = load_master_model()
        if not master["reports_merged"]:
            print("No reports merged yet -- run main.py + merge step first.")
            sys.exit(1)
        summary = {
            "report_name": "Universal_Model",
            "semantic_model_tables": master_model_to_flat_tables(master),
            "visuals": [],  # universal model has no single report's visuals
            "layout": {},
        }
        project_name = args[0] if args else "UniversalProject"
    else:
        summary_path = args[0] if args else "output/migration_summary.json"
        project_name = args[1] if len(args) > 1 else "MigratedProject"
        if not os.path.exists(summary_path):
            print(f"Not found: {summary_path}")
            sys.exit(1)
        with open(summary_path) as f:
            summary = json.load(f)

    project_root = export_full_project(summary, project_name)

    print(f"\nComplete .pbip project written to: {project_root}/")
    print(f"  {project_name}.pbip")
    print(f"  {project_name}.SemanticModel/  (TMDL)")
    print(f"  {project_name}.Report/         (PBIR)")
    print("\nTo open: enable 'Store reports using enhanced metadata format")
    print("(PBIR)' and 'Power BI Project (.pbip) save option' under")
    print("File > Options > Preview features in Power BI Desktop, then")
    print(f"double-click {project_name}.pbip")
    print("\nUNVERIFIED against real Power BI Desktop. If it fails to open,")
    print("paste me the exact error message -- that's how we fix this for real.")