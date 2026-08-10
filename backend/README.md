# Cognos → Power BI Hybrid Migration Engine — POC

This is a working proof-of-concept for the **optimized approach**: rule-based
mapping first, AI fallback only for genuinely complex logic — instead of
sending every calculation to the LLM.

## What it proves tonight

Run against the included sample report, the engine:
- Parses Cognos XML into a standard intermediate JSON model
- Scores each calculation as simple / moderate / moderate_complex / complex
- Maps simple/moderate items with **zero LLM calls** (deterministic, free, fast)
- Sends only complex items (Cognos macros, `case/when`, `prior()` time logic) to OpenAI
- Outputs `.dax` measures, `.m` Power Query columns, and a `migration_summary.json`
  report flagging anything that needs human review

On the sample report: **5 of 6 items (83%) never touch the LLM.** That ratio
is the number to show your manager — it's the direct cost/consistency win
over the original all-AI-first design.

## Set up your credentials (do this once)

**Option A — .env file (recommended, no re-typing every session):**
```bash
cp .env.example .env
# then open .env in any text editor and fill in your real key/endpoint/deployment/version
```
`.env` is listed in `.gitignore`, so it never gets committed or shared by
accident — only the empty `.env.example` template is safe to commit.

**Option B — terminal export (works too, but only lasts the current shell session):**
```bash
export AZURE_OPENAI_API_KEY="<your key>"
export AZURE_OPENAI_ENDPOINT="https://cognos-openai.openai.azure.com"
export AZURE_OPENAI_DEPLOYMENT="cognos-gpt"
export AZURE_OPENAI_API_VERSION="2024-08-01-preview"
```

## Run it

```bash
pip install -r requirements.txt
python main.py sample_reports/Sales_Report_3.xml
```

**Security note:** if a key was ever pasted into a chat, Slack message, or
committed to a repo, treat it as compromised and regenerate it in the
Azure Portal before using it for anything real. Keys belong in `.env`
(git-ignored) or a secrets manager (Azure Key Vault) — never in code,
chat, or a committed file.

Without a key set, it still runs — it just skips any complex item and
logs it as unmapped, so you can see the rule-engine path in isolation.
`Sales_Report_3.xml` happens to have zero moderate_complex/complex items
(all its logic is plain columns + simple totals), so the AI path hasn't
been exercised on a real report yet — the sample synthetic report
(`sales_summary_report.xml`) is currently the only one that triggers it.

## Files

| File | Role in your architecture doc |
|---|---|
| `parser.py` | Steps 7–9: Parse XML → extract metadata → intermediate JSON |
| `complexity_scorer.py` | New step: classify items before routing (the key optimization) |
| `rule_mapper.py` | Deterministic Cognos → DAX/Power Query translation |
| `ai_fallback.py` | Step 10 narrowed: Azure/OpenAI called only for complex items |
| `main.py` | Orchestrates the above + writes migration summary (step 17) |
| `sample_reports/` | Synthetic Cognos XML standing in for the real Cognos Connector |

## Try it with your own report

Cognos report specs are XML — if you can export one from your Cognos
environment (or already have a sample `.xml` from testing the current
approach), drop it in `sample_reports/` and run:

```bash
python main.py sample_reports/your_report.xml
```

The parser expects the same shape as `sales_summary_report.xml`
(`<query><dataItems>...`). Real Cognos XML has more variation than this
synthetic sample, so `parser.py` will likely need small tweaks — that's
expected and is Week 1 work, not a tonight problem.

## What's NOT in this POC (by design — see the roadmap)

- Real Cognos Connector (REST API auth + fetch) — Week 1
- Azure Blob Storage wiring — Week 1
- Incremental per-item validation + self-correction loop — Week 2
- RAG pattern store (reuse mappings across reports instead of fresh LLM
  calls each time) — Week 2
- RLS/security remapping — Week 2
- Staging workspace publish + parallel Cognos-vs-PowerBI validation — Week 3
- Batch/parallel processing across a full report inventory — Week 4

## Next immediate step

Get 2–3 **real** Cognos report XML exports and run them through `parser.py`
directly (`python parser.py your_report.xml`) to see how much the schema
differs from the sample — that tells you exactly what to adjust before
Week 1 connector work starts.
