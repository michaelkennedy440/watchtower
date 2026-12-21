# WATCHTOWER: where we left off

Last updated 2026-12-21. Read this first when resuming. Deeper detail: `docs/DATA_SOURCES.md` (rights), `docs/FRONTEND_API.md` (API spec), `frontend/README.md`.

## What it is
Open-source analytics over publicly released reports of unidentified aerial phenomena (UAP). It collects, normalizes, visualizes and checks reports
against conventional explanations. Hard rules:
- Do not presuppose extraterrestrial activity. Never present an uncorrelated report as evidence of any cause.
- Never fabricate data. Every figure shown comes from the API.
- Never ingest real data until its permitted use is verified (`license_status == "verified"`; the runner and `add_document` enforce it).
- Synthetic data lives only under `tests/` and never in a real database.
- No paid services. Nothing leaves the machine (the assistant is a local Ollama model).
- Do not scrape sites that block automated access or whose terms prohibit it. Do not work around a 403.

## Run it
- API: `python -m uvicorn app.main:app --port 8000` (from the repo root; migrates the DB on startup). Restart it after backend changes.
- Frontend: `cd frontend && npm run dev` (http://localhost:5173). If a page goes blank after edits, restart `npm run dev` (Vite caches stale modules).
- Assistant: needs Ollama running locally. Default model `gemma2:9b` (`WATCHTOWER_OLLAMA_MODEL`, `WATCHTOWER_OLLAMA_URL` override). Others installed: `qwen3.5:4b`, `llama3`.
- Tests: `.venv/Scripts/python -m pytest -q` (114 pass) and `cd frontend && npx tsc --noEmit && npx vitest run` (17 pass).
- After API changes: regenerate `docs/openapi.json` from `create_app().openapi()`, then `cd frontend && npm run gen:api`.
- Repo: https://github.com/michaelkennedy440/watchtower (branch `master`).

## Architecture
- Backend: Python 3.11, FastAPI, SQLAlchemy 2, Pydantic v2, SQLite (PostgreSQL/PostGIS-ready), Alembic (head `0005`, schema changes only via migrations).
- Ingest: `app/ingest/` adapters -> normalize -> dedupe; raw records kept; exact dedup by content hash; cross-source dupes linked, never deleted.
- Precision model: `time_precision` (month/day/minute), `geo_precision` (point/city/region/unspecified/country/null). Midnight = time unknown. Ambiguous state text resolves to null.
- Analysis: `app/analysis/` explainer framework (statuses insufficient_data / unavailable / no_match / candidate; deliberately no "unexplained"), readiness gate, seasonality (year-block bootstrap CI) and per-capita (Census) analyses. P-values are anti-conservative because reports cluster in waves, so the UI uses CIs and effect sizes.
- Assistant: `app/chat/` retrieves facts, matching records (state/year/identifier) and document pages, quotes every untrusted field as a single-line JSON string, and sends it to local Ollama. `POST /chat`. No tools, answers only.
- Documents: `app/documents.py` + `/documents/search`, SQLite FTS5 over page text. Empty until a rights-verified source is loaded.
- Frontend: React 18 + TypeScript + Vite 7 + Tailwind 3. Routes: `/` landing, `/observatory` (globe), `/archive`, `/intelligence`, `/documents`, `/sources`, `/assistant`. Monochrome Stitch design tokens; near-white cursor trail on landing and Observatory (toggle in sidebar, respects reduced motion).
- Pinned on purpose: vite 7, vitest 3, typescript 5 (newer majors broke in this environment).

## Data in the real database (`data/watchtower.db`, git-ignored)
7,468 UAPDrop / Project Blue Book catalog entries (1922-1969): month-level dates (12 are day-level), approximate state-level locations, almost no narrative text.
Excluded at ingest with reasons: GEIPAN 2,719, Hatch 18,116, UK National Archives 11. Backup before Alembic: `data/backup-pre-alembic.db`.

## Rights status (details in docs/DATA_SOURCES.md)
| Source | Status |
|---|---|
| UAPDrop (Blue Book subset) | Verified, ingested. CC BY 4.0 covers the compilation only; required credit text is shown in the app. |
| NUFORC | Prohibited without a signed written license (support@nuforc.org). Mirrors (Kaggle, GitHub, Hugging Face) also barred. Email drafted in DATA_SOURCES.md, **not sent**; needs name and email filled in. |
| war.gov PURSUE releases (602 files, Releases 01-09) | **Not verified.** Site returns 403 to automated fetches. Need the Imagery Use / Web Policy text from war.gov read in a browser. Do not scrape. When verified, start with PDFs only (audio/video may be copyrighted). Page has day-level incident dates and places. |
| NARA | General statement: "generally public domain," item-level exceptions possible. |
| Hugging Face government-document compilations (`lilbeee/ufo`, `LightningRodLabs/war-gov-ufo-pursue-release-01`) | License "other", no rights statement. Use official files, not the copies or their machine-made `inferred_*` columns. |
| Hugging Face NUFORC copies | No (see NUFORC). |

Rule for any Hugging Face dataset: the uploader's tag is self-reported. Check the original owner's terms; a mirror cannot grant rights it does not hold.

## Open items, in priority order
1. **Unblock war.gov:** paste the Imagery Use / Web Policy text from www.war.gov footer. If reuse is allowed, build a loader for the official file list (user downloads in a browser; loader reads from disk), match Blue Book case files to existing records to upgrade month-level dates to day-level.
2. **Send the NUFORC email** (fill `[Your name]`, `[Your email]` in DATA_SOURCES.md). Real record-level explanation checks need a source with exact time and place.
3. **Reporting-volume model (not built):** Poisson regression in `notebooks/reporting_model.ipynb`, trained on Blue Book state-year-month counts, tested on held-out years, exporting coefficients to the API and a tab on Intelligence. It models reporting behavior, not the phenomena, and must say so. Needs optional deps `jupyter scikit-learn statsmodels`.
4. Hugging Face datasets the user has seen before: user to paste names; check each against the rights rule above.
5. Polish: loading skeletons and spacing on Archive / Intelligence / Sources; start script and CI; Archive search and CSV export; case dossier page; assistant streaming and model picker.
6. Later: real explanation providers (weather via NOAA, satellites via CelesTrak, aircraft via adsb.lol ODbL; verify each one's terms first), PostgreSQL/PostGIS. Hosting only when the owner says so.

## Gotchas
- The owner's API may be an old process: `/chat` or `/documents` missing, or "failed to fetch" on POST, means restart uvicorn.
- Stop only processes you started. Do not kill the owner's servers.
- Treat downloaded files as untrusted; run Python on them with `-I` from a separate directory.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Windows LF/CRLF warnings are harmless.
- Owner style: short answers, numbered steps, one concrete next action, specific time estimates ("ADHD mode"; "stop adhd mode" turns it off).
