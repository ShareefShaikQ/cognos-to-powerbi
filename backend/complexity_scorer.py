"""
complexity_scorer.py
This is the key optimization vs the original approach: instead of sending
EVERY data item to the LLM, we score each one first and only route the
genuinely complex ones to AI. Simple/moderate items go through fast,
deterministic rule-based mapping.
"""

COMPLEX_SIGNALS = [
    "#prompt(",      # Cognos macro
    "case",          # conditional branching
    "prior(",        # time-intelligence style lookback
    "select distinct",  # embedded subquery
    " in (",         # set membership subquery
]

MODERATE_SIGNALS = [
    "total(",
    "/",
    "-",
    "+",
]


def score_item(expression: str) -> str:
    expr_lower = expression.lower()

    complex_hits = sum(1 for sig in COMPLEX_SIGNALS if sig in expr_lower)
    if complex_hits >= 2:
        return "complex"
    if complex_hits == 1:
        return "moderate_complex"  # borderline: still routes to AI, but flagged separately

    moderate_hits = sum(1 for sig in MODERATE_SIGNALS if sig in expr_lower)
    if moderate_hits >= 1:
        return "moderate"

    return "simple"


def score_report(intermediate_model: dict) -> dict:
    scored_queries = []
    all_items = []

    for query in intermediate_model["queries"]:
        scored_items = []
        for item in query["data_items"]:
            # A malformed/suspicious item (flagged by parser.py) always goes
            # to human review, regardless of what the text pattern-matching
            # would otherwise say -- never let a broken expression get
            # "confidently" rule-mapped or silently sent to the LLM.
            if item.get("malformed"):
                complexity = "needs_review"
            else:
                complexity = score_item(item["expression"])
            scored_item = {**item, "complexity": complexity}
            scored_items.append(scored_item)
            all_items.append(scored_item)
        scored_queries.append({**query, "data_items": scored_items})

    summary = {
        "simple": sum(1 for i in all_items if i["complexity"] == "simple"),
        "moderate": sum(1 for i in all_items if i["complexity"] == "moderate"),
        "moderate_complex": sum(1 for i in all_items if i["complexity"] == "moderate_complex"),
        "complex": sum(1 for i in all_items if i["complexity"] == "complex"),
        "needs_review": sum(1 for i in all_items if i["complexity"] == "needs_review"),
    }
    total = len(all_items) or 1
    ai_routed = summary["moderate_complex"] + summary["complex"]
    summary["ai_fallback_pct"] = round(100 * ai_routed / total, 1)
    summary["rule_based_pct"] = round(100 * (summary["simple"] + summary["moderate"]) / total, 1)
    summary["total_data_items"] = total

    return {**intermediate_model, "queries": scored_queries, "complexity_summary": summary}


if __name__ == "__main__":
    import json
    from parser import parse_cognos_xml

    model = parse_cognos_xml("sample_reports/Sales_Report_3.xml")
    scored = score_report(model)
    print(json.dumps(scored["complexity_summary"], indent=2))
