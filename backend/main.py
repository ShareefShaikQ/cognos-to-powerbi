"""
main.py
Orchestrates the full POC pipeline (steps 7-17 of your architecture)
across ALL queries in a report:

  parse XML -> intermediate JSON (multi-query aware, flags data issues)
    -> complexity scoring
      -> rule-based mapping (simple/moderate items, no LLM)
      -> AI fallback (moderate_complex/complex items only, uses AZURE_OPENAI_API_KEY)
      -> filter parameters -> Power BI parameter/RLS draft mapping
    -> write migration_summary.json  (stands in for step 17)

Run:
    (fill in .env from .env.example, or export AZURE_OPENAI_API_KEY etc.)
    python main.py sample_reports/Sales_Report_3.xml
"""
import sys
import os
import json
import re

from parser import parse_cognos_xml
from complexity_scorer import score_report
from rule_mapper import map_simple_or_moderate, map_filter_to_rls_or_parameter, clean_field_ref
from ai_fallback import convert_complex_item
from table_mapping import build_segment_table_map, infer_table_name


def run_pipeline(xml_path: str, output_dir: str = "output"):
    os.makedirs(output_dir, exist_ok=True)

    print(f"[1/6] Parsing Cognos XML: {xml_path}")
    model = parse_cognos_xml(xml_path)
    if model["parse_warnings"]:
        print(f"      -> {len(model['parse_warnings'])} data-quality warning(s) found in source XML:")
        for w in model["parse_warnings"]:
            print(f"         ! {w}")

    print("[2/6] Scoring complexity of each data item across all queries")
    scored = score_report(model)
    # Preserve visuals AND layout from parser -- both are needed for
    # Phase 2 (Power BI generation), not just visuals.
    scored["visuals"] = model.get("visuals", [])
    scored["layout"] = model.get("layout", {})
    print(f"      -> {scored['complexity_summary']}")

    dax_measures = []
    power_query_columns = []
    unmapped = []
    needs_review = []
    ai_generated = []

    has_key = bool(os.environ.get("AZURE_OPENAI_API_KEY"))

    print("[3/6] Rule-based mapping (simple/moderate items)")
    seen_measures = set()
    seen_columns = set()
    query_table_maps = {}
    tables = {}

    def _ensure_table(name):
        return tables.setdefault(name, {"columns": [], "measures": []})

    for query in scored["queries"]:
        segment_table_map = build_segment_table_map(query["data_items"])
        query_table_maps[query["query_name"]] = segment_table_map

        for item in query["data_items"]:
            if item["complexity"] == "needs_review":
                needs_review.append(f"{query['query_name']}.{item['name']}")
            elif item["complexity"] in ("simple", "moderate"):
                mapped = map_simple_or_moderate(item, segment_table_map)
                table_name = infer_table_name(item["expression"], item["name"], segment_table_map)
                if mapped["target"] == "dax_measure" and mapped["output"] not in seen_measures:
                    seen_measures.add(mapped["output"])
                    dax_measures.append(mapped["output"])
                    dax_expr = mapped["output"].split("=", 1)[1].strip() if "=" in mapped["output"] else mapped["output"]
                    table = _ensure_table(table_name)
                    table["measures"].append({"name": item["name"], "dax": dax_expr})

                    source_col = item.get("source_column") or clean_field_ref(item["expression"])
                    if not any(c["name"] == source_col for c in table["columns"]):
                        column_type = "decimal" if item.get("aggregate") == "total" else "string"
                        table["columns"].append({
                            "name": source_col,
                            "source_column": source_col,
                            "data_type": column_type,
                            "is_hidden": True,
                        })
                elif mapped["target"] == "power_query_column" and mapped["output"] not in seen_columns:
                    seen_columns.add(mapped["output"])
                    power_query_columns.append(mapped["output"])
                    
                    column_type = "decimal" if item.get("aggregate") == "total" else "string"
                    _ensure_table(table_name)["columns"].append({
                        "name": item["name"],
                        "source_column": item.get("source_column", item["name"]),
                        "data_type": column_type,
                    })
                elif mapped["target"] == "needs_review":
                    needs_review.append(f"{query['query_name']}.{item['name']}")
                elif mapped["target"] == "unmapped":
                    unmapped.append(f"{query['query_name']}.{item['name']}")

    print("[4/6] AI fallback for moderate_complex/complex items")
    for query in scored["queries"]:
        segment_table_map = query_table_maps[query["query_name"]]
        table_context = {
            item["name"]: infer_table_name(item["expression"], item["name"], segment_table_map)
            for item in query["data_items"]
        }

        for item in query["data_items"]:
            if item["complexity"] in ("moderate_complex", "complex"):
                if not has_key:
                    print(f"      -> SKIPPED '{query['query_name']}.{item['name']}' (no AZURE_OPENAI_API_KEY set)")
                    unmapped.append(f"{query['query_name']}.{item['name']}")
                    continue
                try:
                    result = convert_complex_item(item, table_context=table_context)
                    dax_measures.append(result["dax_measure"])
                    ai_generated.append({**result, "query_name": query["query_name"]})
                    flag = " [NEEDS HUMAN REVIEW]" if result.get("needs_human_review") else ""
                    print(f"      -> AI-mapped '{query['query_name']}.{item['name']}' "
                          f"(confidence: {result.get('confidence')}){flag}")

                    ai_table = table_context.get(item["name"], "Fact_Unknown")
                    dax_full = result["dax_measure"]
                    dax_expr = dax_full.split("=", 1)[1].strip() if "=" in dax_full else dax_full
                    _ensure_table(ai_table)["measures"].append({
                        "name": item["name"], "dax": dax_expr,
                        "needs_human_review": result.get("needs_human_review", False),
                    })

                    for ref_table, ref_column in re.findall(r"'([^']+)'\[([^\]]+)\]", dax_expr):
                        ref_table_obj = _ensure_table(ref_table)
                        if not any(c["name"] == ref_column for c in ref_table_obj["columns"]):
                            ref_table_obj["columns"].append({
                                "name": ref_column,
                                "source_column": ref_column,
                                "data_type": "decimal",
                                "is_hidden": True,
                            })
                except Exception as e:
                    print(f"      -> FAILED '{query['query_name']}.{item['name']}': {e}")
                    unmapped.append(f"{query['query_name']}.{item['name']}")

    print("[5/6] Mapping prompted filters -> Power BI parameters / RLS drafts")
    filter_mappings = []
    seen_filters = set()
    for query in scored["queries"]:
        segment_table_map = query_table_maps.get(query["query_name"], {})
        for f in query["filters"]:
            if f in seen_filters:
                continue
            seen_filters.add(f)
            filter_mappings.append({
                "query_name": query["query_name"],
                **map_filter_to_rls_or_parameter(f, segment_table_map, query["data_items"]),
            })

    print("[6/6] Writing output artifacts")

    dax_path = os.path.join(output_dir, "measures.dax")
    with open(dax_path, "w") as f:
        f.write("// Auto-generated DAX measures\n\n")
        f.write("\n".join(dax_measures))

    pq_path = os.path.join(output_dir, "power_query_columns.m")
    with open(pq_path, "w") as f:
        f.write("// Auto-generated Power Query column mappings\n\n")
        f.write("\n".join(power_query_columns))

    summary = {
        "report_name": scored["report_name"],
        "package": scored["package"],
        "num_queries": len(scored["queries"]),
        "complexity_summary": scored["complexity_summary"],
        "parse_warnings": scored["parse_warnings"],
        "rule_based_items": len(dax_measures) + len(power_query_columns) - len(ai_generated),
        "ai_generated_items": len(ai_generated),
        "unmapped_items": unmapped,
        "needs_review_items": needs_review,
        "ai_needs_human_review": [
            f"{r['query_name']}.{r['name']}"
            for r in ai_generated
            if r.get("needs_human_review")
        ],
        "ai_details": ai_generated,
        "prompt_parameters": scored["prompt_parameters"],
        "filter_to_powerbi_mappings": filter_mappings,
        "semantic_model_tables": tables,
        "visuals": scored.get("visuals", []),
        "layout": scored.get("layout", {}),
    }
    summary_path = os.path.join(output_dir, "migration_summary.json")
    with open(summary_path, "w") as f:
        json.dump(summary, f, indent=2)

    print(f"\nDone. Outputs written to '{output_dir}/':")
    print(f"  - {dax_path}")
    print(f"  - {pq_path}")
    print(f"  - {summary_path}")
    return summary


if __name__ == "__main__":
    xml_path = sys.argv[1] if len(sys.argv) > 1 else "sample_reports/Sales_Report_3.xml"
    run_pipeline(xml_path)