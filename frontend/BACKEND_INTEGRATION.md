# Backend integration notes

This frontend is wired to the 9 endpoints from the brief. A few implementation
decisions had to be made because the brief didn't fully specify the wire
format — they're all centralized so they're easy to adjust to match your
actual FastAPI backend.

## Where to look

- **`src/services/httpClient.ts`** — axios instance, base URL (configurable
  live from the Settings page, persisted to localStorage), and error
  normalization.
- **`src/services/migrationService.ts`** — one function per endpoint. This is
  the only file that needs to change if your routes, verbs, or param names
  differ.
- **`src/services/normalize.ts`** — defensively maps backend JSON (tried both
  `camelCase` and `snake_case` field names) into the frontend's TypeScript
  types, with safe fallbacks instead of throwing. Adjust the `pick(...)` key
  lists here if your backend uses different field names.

## Assumptions made

1. **Migration id as a query param.** The brief lists `GET /migration-summary`,
   `GET /semantic-model`, etc. without `{id}` in the path, so every GET call
   sends `?migration_id=...`. If your backend expects the id in the path
   instead, change the relevant call in `migrationService.ts`.
2. **No "list migrations" endpoint** was specified, so "Recent migrations" on
   the Dashboard is tracked client-side (localStorage) as the user uploads
   reports in this browser. Swap `MigrationContext`'s `recordMigration`/
   `recentMigrations` for a real `GET /migrations` call whenever you add one.
3. **`/generate-report`** is called with `{ migration_id, report }`, where
   `report` is the JSON produced by the Report Authoring canvas (pages →
   visuals → x/y/width/height/type/fields). Adjust the shape in
   `migrationService.generateReport` to match what your PBIR generator
   expects.
4. **Health payload** is normalized to `{ status, blobStorage, powerBi,
   version }`; adjust `normalizeHealth` if your `/health` response differs.

## Report Authoring canvas — important caveat

The Report Authoring page is a **custom-built drag/drop canvas**, not a live
embed of Microsoft's proprietary Power BI Report Authoring SDK
(`powerbi-report-authoring`). That SDK requires an active Power BI Premium
workspace, an Azure AD app registration, and a live embed token minted by
your backend against a real report — none of which are available in this
environment.

The canvas supports everything functionally: visual toolbox (18 visual
types), drag/resize/duplicate/delete/lock/hide, field well with drag-and-drop
from the semantic model, selection pane with z-ordering, align/distribute,
undo/redo, snap-to-grid, multi-page support, and auto-population from the
backend's parsed Cognos visuals (`GET /visuals`) mapped onto the generated
semantic model (`GET /semantic-model`). It serializes to a PBIR-shaped JSON
structure and POSTs it to `/generate-report`.

If/when you have real Power BI Premium + AAD credentials, the natural next
step is to replace `ReportAuthoringPage`'s canvas with a live
`powerbi-client` embed session, using this canvas's `DesignerReport` shape as
the seed data. The Settings page already has a place to add workspace/tenant
config for that.
