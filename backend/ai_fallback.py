"""
ai_fallback.py
Only invoked for items the complexity_scorer marked 'moderate_complex' or
'complex'. Uses AZURE OpenAI (matches your architecture doc's "Azure
OpenAI (AI Analysis)" component) rather than plain OpenAI.

SECURITY: never hardcode the key here or anywhere in this repo. Set these
as environment variables on your own machine before running:

    export AZURE_OPENAI_API_KEY="<your key, freshly rotated>"
    export AZURE_OPENAI_ENDPOINT="https://cognos-openai.openai.azure.com"
    export AZURE_OPENAI_DEPLOYMENT="cognos-gpt"
    export AZURE_OPENAI_API_VERSION="2024-08-01-preview"   # confirm exact
        # value in Azure Portal -> your resource -> Keys and Endpoint /
        # Model deployments -- the version string you pasted was truncated
"""
import os
import json
import re
from openai import AzureOpenAI
from dotenv import load_dotenv

load_dotenv()  # reads .env in the current directory if present; no-op if absent
              # (terminal `export` vars still work fine and take precedence)

SYSTEM_PROMPT = """You are a migration engine converting IBM Cognos report
calculations into Power BI equivalents. You will be given a single Cognos
data item (name, aggregate type, and raw Cognos expression, possibly with
macros like #prompt(...)# or ?pName? style prompts, case/when logic, or
prior() time-intelligence).

Return STRICT JSON only, no markdown, no commentary, with this shape:
{
  "name": "<data item name>",
  "dax_measure": "<a complete, valid-looking DAX measure definition, e.g. 'MeasureName = ...'>",
  "assumptions": "<1-2 sentences on what you assumed, e.g. how a prompt became a Power BI parameter/slicer>",
  "confidence": "high" | "medium" | "low",
  "needs_human_review": true | false
}
Rules:
- Translate prompt macros into a reference to a Power BI "What-if" parameter or RLS filter, and say so in assumptions.
- Translate prior(...) into a DAX time-intelligence pattern (e.g. using CALCULATE + relevant date logic), noting the fiscal calendar assumption.
- CRITICAL: any division in the generated DAX MUST use the DIVIDE() function with a BLANK() or 0 fallback (e.g. DIVIDE(a, b, BLANK())), NEVER the raw "/" operator. Raw division throws a runtime error in Power BI when the denominator is exactly 0, which a plain ISBLANK() check does not catch.
- If the logic is too ambiguous to translate confidently, set confidence to "low" and needs_human_review to true, and still provide your best-effort DAX.
"""


def _get_client() -> AzureOpenAI:
    api_key = os.environ.get("AZURE_OPENAI_API_KEY")
    endpoint = os.environ.get("AZURE_OPENAI_ENDPOINT")
    api_version = os.environ.get("AZURE_OPENAI_API_VERSION", "2024-08-01-preview")

    if not api_key or not endpoint:
        raise RuntimeError(
            "AZURE_OPENAI_API_KEY and AZURE_OPENAI_ENDPOINT must be set as "
            "environment variables (not hardcoded in code)."
        )

    return AzureOpenAI(api_key=api_key, azure_endpoint=endpoint, api_version=api_version)


def _extract_json(raw_text: str) -> dict:
    """Strip markdown code fences if the model wrapped its JSON in them
    despite instructions not to, then parse."""
    text = raw_text.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.lower().startswith("json"):
            text = text[4:]
    return json.loads(text.strip())


def convert_complex_item(item: dict, table_context: dict = None) -> dict:
    client = _get_client()
    deployment = os.environ.get("AZURE_OPENAI_DEPLOYMENT", "cognos-gpt")

    user_payload = {
        "name": item["name"],
        "aggregate": item["aggregate"],
        "cognos_expression": item["expression"],
    }
    if table_context:
        user_payload["known_table_names_already_used_in_this_report"] = table_context
        user_payload["instruction"] = (
            "IMPORTANT: reuse these exact table names in your DAX wherever "
            "you reference the same underlying data. Do not invent "
            "different table names for tables that already appear above -- "
            "that breaks the semantic model when multiple measures are "
            "combined into one Power BI dataset."
        )

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": json.dumps(user_payload)},
    ]

    try:
        response = client.chat.completions.create(
            model=deployment,  # for Azure this is the DEPLOYMENT name, not a model name
            temperature=0,
            response_format={"type": "json_object"},
            messages=messages,
        )
    except Exception as e:
        # Some Azure deployments/model versions reject response_format --
        # retry once without it rather than failing outright.
        if "response_format" in str(e).lower() or "unsupported" in str(e).lower():
            response = client.chat.completions.create(
                model=deployment, temperature=0, messages=messages,
            )
        else:
            raise

    raw_text = response.choices[0].message.content
    try:
        result = _extract_json(raw_text)
    except json.JSONDecodeError as e:
        raise RuntimeError(
            f"Model did not return valid JSON for item '{item['name']}'. "
            f"Raw response: {raw_text[:300]}"
        ) from e

    # Defensive defaults -- never let a missing field crash main.py
    result.setdefault("name", item["name"])
    result.setdefault("dax_measure", f"-- AI did not return a measure for {item['name']}, needs manual authoring")
    result.setdefault("assumptions", "none provided")
    result.setdefault("confidence", "low")
    result.setdefault("needs_human_review", True)

    # Safety net: don't just trust the prompt instruction about DIVIDE().
    # Models don't always follow it -- check the actual output for a raw
    # division operator not already wrapped in DIVIDE(...).
    dax = result["dax_measure"]
    if _has_unsafe_division(dax):
        result["needs_human_review"] = True
        result["assumptions"] += (
            " [AUTO-FLAGGED: contains a raw '/' division that is not wrapped "
            "in DIVIDE() -- this can throw a runtime error in Power BI if the "
            "denominator is 0. Review before publishing.]"
        )

    result["target"] = "dax_measure_ai_generated"
    return result


def _has_unsafe_division(dax: str) -> bool:
    """True if the DAX contains a '/' character used as an operator outside
    of a DIVIDE(...) call. Simple heuristic, not a full DAX parser -- good
    enough to flag for human review, not to silently auto-fix.

    Two things must be stripped before checking, or this false-positives:
      1. DIVIDE(...) calls themselves (the safe usage)
      2. Quoted string literals (e.g. "N/A" contains a '/' that is text,
         not a division operator)
    """
    without_strings = re.sub(r'"[^"]*"', '', dax)
    without_divide_calls = re.sub(r"DIVIDE\s*\([^)]*\)", "", without_strings, flags=re.IGNORECASE)
    return "/" in without_divide_calls


if __name__ == "__main__":
    from parser import parse_cognos_xml
    from complexity_scorer import score_report

    if not os.environ.get("AZURE_OPENAI_API_KEY"):
        print("Set AZURE_OPENAI_API_KEY / AZURE_OPENAI_ENDPOINT before running directly. Skipping live call.")
    else:
        model = parse_cognos_xml("sample_reports/Sales_Report_3.xml")
        scored = score_report(model)
        for query in scored["queries"]:
            for item in query["data_items"]:
                if item["complexity"] in ("moderate_complex", "complex"):
                    print(json.dumps(convert_complex_item(item), indent=2))

                    