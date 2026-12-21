# WATCHTOWER API: frontend integration spec (v0.3.0)

Run: `.venv/Scripts/python -m uvicorn app.main:app` (migrations apply on startup). Base URL `http://127.0.0.1:8000`.
Interactive docs: `/docs`. Machine-readable schema: `docs/openapi.json` (OpenAPI 3.1, use it for codegen).
All responses are JSON. Timestamps are ISO-8601 without a timezone suffix (see "Dates"). No auth. CORS allows GET from `http://localhost:3000` and `:5173` (also `127.0.0.1`). Add origins with `WATCHTOWER_CORS_ORIGINS=https://a.example,https://b.example` (comma-separated) before starting the server.
Samples below are real responses from the current database (7,468 records), trimmed where marked `...`.

## Rules the UI must follow (data honesty)
1. **Show attribution** wherever data is displayed: `attribution[]` (in `/sightings`, `/stats/summary`, `/stats/by-region`) or `/meta.sources[].attribution`. Required by CC BY 4.0.
2. **Never present counts as evidence of any cause.** Each stats response carries a `note`. Show it near the chart.
3. **Dates:** render `observed_display`, never `observed_at`. For `time_precision="month"`, `observed_at` is the 1st of the month and is *not* an event day.
4. **Locations:** if `location_is_approximate` is true, do not plot a point or cluster. Use state/region choropleths (`/stats/by-region`). Current data is all approximate (state-level centroids).
5. **Unknown is not zero.** Show `shape: "unknown"`, null duration and null description as "not recorded". Use `/meta.coverage.field_completeness` to decide which filters/charts are meaningful (today shape and duration are 0%).
6. Show `/meta.caveats` as-is. They are generated from the data in the current selection.

## Common filters
Accepted by every `/sightings` list, `/stats/*` and `/meta` endpoint (all optional):

| Param | Type | Notes |
|---|---|---|
| `start`, `end` | date `YYYY-MM-DD` | Inclusive. Month-precision records match if their month overlaps the range. |
| `country` | string | Case-insensitive, normalized (`US`). |
| `state` | 2 letters | USPS code, e.g. `OH` (422 if not 2 chars). |
| `region` | string | Raw region text, case-insensitive. Prefer `state`. |
| `shape` | string | Normalized shape, e.g. `disk`. |
| `source` | string | Source name, e.g. `UAPDrop`. |
| `origin` | string | Upstream archive inside a source, e.g. `us_nara_bluebook`. |
| `min_duration`, `max_duration` | seconds | |
| `min_lat`, `max_lat`, `min_lon`, `max_lon` | float | Bounding box (applies to approximate coordinates too). |
| `include_duplicates` | bool, default false | Probable cross-source duplicates are hidden by default. |
| `include_synthetic` | bool, default false | Test data. Leave off. |

## Endpoints

### `GET /meta`: dataset description. Call once at startup.
Response: `{api_version, sources[], coverage, enums, caveats[], last_ingest}`
- `sources[]`: `{id, name, url, license, license_status, is_synthetic, attribution, record_count, origins{origin: count}}`
- `coverage`: `{records, earliest, latest, by_time_precision{}, by_geo_precision{}, countries{}, us_states_covered, field_completeness{}}`
  - `us_states_covered` counts 50 states plus DC (51 = all).
  - `field_completeness` values are fractions 0 to 1: `coordinates, state_code, description, shape_known, duration, source_url, time_of_day`.
- `enums`: definitions of every `time_precision` and `geo_precision` value (use for legends/tooltips).
- `last_ingest`: `{id, finished_at, status}` or null.

```json
{"api_version":"0.2.0",
 "sources":[{"id":1,"name":"UAPDrop","url":"https://www.uapdrop.com/data.html","license":"CC BY 4.0 (compiled dataset)",
   "license_status":"verified","is_synthetic":false,
   "attribution":"UAPDrop. \"UAP Sightings Open Dataset.\" https://www.uapdrop.com/data.html (CC BY 4.0)",
   "record_count":7468,"origins":{"us_nara_bluebook":7468}}],
 "coverage":{"records":7468,"earliest":"1922-10-01T00:00:00","latest":"1969-12-01T00:00:00",
   "by_time_precision":{"month":7456,"day":12},"by_geo_precision":{"region":7456,"unspecified":12},
   "countries":{"US":7468},"us_states_covered":51,
   "field_completeness":{"coordinates":1.0,"state_code":0.9963,"description":0.0016,"shape_known":0.0,"duration":0.0,"source_url":1.0,"time_of_day":0.0}},
 "enums":{"time_precision":{"month":"only year+month known; ...","day":"...","minute":"..."},
          "geo_precision":{"point":"...","city":"...","region":"approximate region/state-level coordinates; not the event site","unspecified":"...","country":"...","null":"no usable coordinates"}},
 "caveats":["Counts of reports are not evidence of any particular cause.",
   "7456 records have month-only dates; do not analyse by day or time of day.",
   "7468 records have approximate or unspecified locations; use state/region counts, not point maps.",
   "Shape is unknown for nearly all records in this selection.",
   "Most records have no narrative description (archive catalog entries)."],
 "last_ingest":{"id":1,"finished_at":"2026-12-19T17:02:07.323229","status":"completed"}}
```

### `GET /stats/by-region`: US state choropleth data
Extra param: `sort=count|name` (default `count`). Only `country=US` records. Join to map geometry on `code` (USPS, includes `DC`).
Response: `{country, total, resolved, unresolved, items[], attribution[], note}`; `items[]`: `{code, name, count, share, earliest, latest}`.
`share` is a fraction of `total` (including unresolved). `unresolved` counts records that name no single state (multi-state, offshore, ambiguous). Show it as a footnote, never assign it.
States with zero records are absent from `items`; render them as 0.
```json
{"country":"US","total":7468,"resolved":7440,"unresolved":28,
 "items":[{"code":"OH","name":"Ohio","count":1011,"share":0.1354,"earliest":"1947-07-01T00:00:00","latest":"1969-11-01T00:00:00"},
          {"code":"CA","name":"California","count":591,"share":0.0791,"earliest":"1947-06-01T00:00:00","latest":"1969-09-01T00:00:00"}, ...],
 "attribution":["UAPDrop. \"UAP Sightings Open Dataset.\" https://www.uapdrop.com/data.html (CC BY 4.0)"],
 "note":"Grouped by the state named in the record, not by mapped coordinates. Counts are of reports (or archive entries), not evidence of any particular cause."}
```

### `GET /stats/by-year`: time series
Response: `[{key: "1957", count: 778}, ...]` sorted by year ascending (key is a 4-digit string). Years with no records are absent; fill gaps as 0. Counts are by the (possibly month-precision) observed year.
Samples: `[{"key":"1922","count":1},{"key":"1947","count":46},{"key":"1948","count":43}, ...]`

### `GET /stats/by-shape`, `GET /stats/by-country`
Response: `[{key: string|null, count}]` sorted by count desc. Today: `[{"key":"unknown","count":7468}]` and `[{"key":"US","count":7468}]`. Hide the shape chart when `field_completeness.shape_known` is near 0.

### `GET /stats/summary`: headline numbers for the current filter
```json
{"total":7468,"earliest":"1922-10-01T00:00:00","latest":"1969-12-01T00:00:00","with_coordinates":7468,
 "by_time_precision":{"month":7456,"day":12},"by_geo_precision":{"region":7456,"unspecified":12},
 "attribution":["UAPDrop. \"UAP Sightings Open Dataset.\" https://www.uapdrop.com/data.html (CC BY 4.0)"],
 "note":"Counts are of reports (or archive entries), not evidence of any particular cause."}
```
`by_geo_precision` uses the string `"None"` as the key for records with no usable coordinates.

### `GET /sightings`: paged list
Params: common filters plus `limit` (1 to 500, default 50) and `offset` (>= 0). Ordered by `observed_at`, `id` ascending.
Response: `{attribution[], total, limit, offset, items[]}`. `total` is the count for the filter, not the page.

Item fields:

| Field | Type | Meaning |
|---|---|---|
| `id`, `source_id` | int | |
| `observed_at` | datetime | Do not display directly. UTC if `tz_known`, else local wall-clock; month precision = 1st of month. |
| `observed_display` | string | **Display this.** `1952-07` (month), `1952-07-14` (day), `1952-07-14T21:30 local` or `... UTC` (minute). |
| `observed_period_end` | date | Last possible day (end of month for month precision; same day otherwise). Use for range logic. |
| `time_precision` | `month\|day\|minute` | |
| `time_of_day_known` | bool | True only for `minute`. |
| `tz_known` | bool | |
| `latitude`, `longitude` | float\|null | Approximate when `location_is_approximate`. |
| `geo_precision` | `point\|city\|region\|unspecified\|country\|null` | See `/meta.enums`. |
| `location_is_approximate` | bool | True unless `geo_precision == "point"`. |
| `city`, `region`, `country`, `state_code` | string\|null | `state_code` is USPS, US only, null when ambiguous. `city` may hold "City State" text when the source did not separate them. |
| `shape`, `shape_raw` | string, string\|null | `unknown` when not recorded. |
| `duration_seconds`, `duration_raw` | float\|null, string\|null | |
| `description` | string\|null | Null for archive catalog stubs (original text stays in `raw_record`). |
| `source_url` | string\|null | Link to the authoritative record (e.g. National Archives catalog). Show as "View source". |
| `origin` | string\|null | Upstream archive, e.g. `us_nara_bluebook`. |
| `verification_status` | string\|null | `vetted_government_archive` = a genuine archive record. It does **not** mean the sighting was verified. |
| `duplicate_of_id` | int\|null | Set for probable cross-source duplicates (hidden by default). |
| `quality_flags` | comma-separated string | e.g. `date_month_precision`, `coords_approximate_state_level`, `description_boilerplate`, `time_unknown`, `tz_unknown`, `coords_out_of_range`, `shape_unmapped`, `duration_unparsed`. Split on `,`. Empty string when none. |

```json
{"attribution":["UAPDrop. ... (CC BY 4.0)"],"total":1,"limit":1,"offset":0,
 "items":[{"id":6870,"source_id":1,"observed_at":"1952-07-01T00:00:00","tz_known":false,"time_precision":"month",
  "latitude":39.139902,"longitude":-84.506446,"geo_precision":"region","city":"Cincinnati Ohio","region":null,
  "country":"US","state_code":"OH","shape":"unknown","shape_raw":null,"duration_seconds":null,"duration_raw":null,
  "description":null,"duplicate_of_id":null,"source_url":"https://catalog.archives.gov/id/28945769",
  "verification_status":"vetted_government_archive","origin":"us_nara_bluebook",
  "quality_flags":"time_unknown,tz_unknown,date_month_precision,description_boilerplate,coords_approximate_state_level",
  "observed_display":"1952-07","observed_period_end":"1952-07-31","time_of_day_known":false,"location_is_approximate":true}]}
```

### `GET /sightings/{id}`: detail with provenance
Same fields as a list item plus `source` (`{id,name,url,license,license_status,is_synthetic,attribution}`), `raw_record` (the original record exactly as received, all string values) and `ingest_run_id`. 404 `{"detail":"sighting not found"}` for unknown ids.
Sample `raw_record`: `{"external_id":"US-BB-NAID-28945769","title":"CINCINNATI OHIO, July 1952","location_name":"CINCINNATI OHIO","latitude":"39.139902","longitude":"-84.506446","observed_at":"1952-07-01T00:00:00Z","source_key":"us_nara_bluebook","source_url":"https://catalog.archives.gov/id/28945769","summary":"Project Blue Book file-unit record ...","coordinate_precision":"","country_code":"US"}`

### `GET /sources`
`[{id,name,url,license,license_status,is_synthetic,attribution}]`

### `GET /ingest/runs?limit=50`
Newest first. `[{id,source_id,started_at,finished_at,status,n_read,n_inserted,n_duplicate,n_rejected,n_linked,n_excluded,exclusion_note}]`. `status` is `running|completed|failed`. `exclusion_note` is a JSON string `{"counts":{upstream:n},"reasons":{upstream:text}}` listing records skipped for unclear usage rights. Useful for an "About the data" page.

## Analysis endpoints (v0.3.0)
All accept the common filters. These are descriptive tools: show each response's `caveats` and `note`.

### `GET /analysis/readiness`: which explainers can run on this selection
`{total, explainers[], note}`; each explainer: `{name, description, requires{time_precision,geo_precision,tz_known}, provider_configured, eligible, ineligible, ineligible_reasons{text: count}, can_run}`.
Use it to disable or explain UI actions. Today: `aircraft_proximity` needs minute-level UTC time and a point location, so `eligible: 0`, `provider_configured: false`, `can_run: false`. Reasons are not exclusive: one record can count under several (e.g. 7,456 "month, needs minute" and 7,468 "timezone unknown").

### `GET /sightings/{id}/explain`: check conventional explanations for one record
`{sighting_id, observed_display, findings[], note}`; finding: `{explainer, status, summary, evidence[], limitations[], data_provenance}`.
`status`: `insufficient_data` (record too imprecise; summary lists why), `unavailable` (no data provider configured), `no_match` (checked, nothing found), `candidate` (a conventional source is consistent; `evidence[]` sorted nearest first).
There is intentionally no "unexplained" status. Never label `no_match` or `insufficient_data` as "unexplained". Show `limitations` with any `candidate`. 404 for unknown id.
```json
{"sighting_id":6870,"observed_display":"1952-07","findings":[{"explainer":"aircraft_proximity","status":"insufficient_data",
 "summary":"Record is too imprecise for this check: time precision is 'month', needs 'minute'; location precision is 'region', needs 'point'; timezone unknown (needs UTC time)",
 "evidence":[],"limitations":[],"data_provenance":null}],"note":"Explainers check conventional explanations. ..."}
```

### `GET /analysis/seasonality`: reports by calendar month
`{status, total, years_used, months[], chi2, df, p_value, effect_size, caveats[], attribution[]}`; month: `{month, name, observed, expected, ratio, ratio_ci95:[lo,hi]}`.
`expected` spreads each year's total across months by days, so busy years do not look seasonal. `status:"insufficient_data"` (with `min_records`) when fewer than 100 records.
**Display `ratio` with `ratio_ci95`; a month whose interval includes 1 is indistinguishable from flat. Do not headline `p_value`:** reports cluster in waves, so it is far too small (real data: p about 4e-72). `effect_size` (about 0.07) is the honest magnitude. The interval resamples whole years.
Real result: ratios Jul 1.31 [1.13, 1.53], Aug 1.43 [1.02, 1.90], Dec 0.69 [0.54, 0.87], Jan 0.74 [0.59, 0.92]; other months' intervals include 1. This is a description of when reports were filed in this archive, not an explanation.

### `GET /analysis/per-capita`: reports per 100,000 person-years by US state
`{status, years[], national_rate_per_100k_person_years, min_count_for_ci, items[], caveats[], attribution[]}`; item: `{code, name, count, person_years, rate_per_100k_person_years, relative_to_national, ci95:[lo,hi]|null}`, sorted by rate descending.
`ci95` is null when `count < min_count_for_ci` (20): show such rows greyed out as unreliable. Uses US Census decennial population, linearly interpolated; years used are those with any records in the selection, so set `start`/`end` to compare like periods (e.g. `start=1950-01-01&end=1969-12-31`).
Top rates are small-population or military-heavy states (AK 2.6, NV 1.3, NM 1.1 vs national 0.18). Treat as reporting-rate differences, possibly reflecting where reports were collected, not event rates. Do not rank states as "hotspots" in the UI copy.

## Errors
- `422`: validation error, body `{"detail":[{"loc":[...],"msg":"...","type":"..."}]}` (bad date, `limit` out of range, `state` not 2 chars).
- `404`: unknown sighting id.

## Current data profile (2026-12-21)
(analysis endpoints added the same day)
7,468 US Project Blue Book catalog entries (1922-1969, mostly 1950s and 1960s), month-level dates for 99.8%, state-level coordinates, no shape, duration or narratives. Suitable for: state choropleth, yearly trend, per-state drill-down list with links to the National Archives record. Not suitable for: point maps, clustering, time-of-day or seasonal-by-day analysis, shape charts.

## Assistant (local LLM)

`POST /chat` with `{"messages": [{"role": "user"|"assistant", "content": "..."}]}` (last message must be the user's; max 40 messages, 2000 chars each).
Returns `{answer, model, grounded_in, notice}`. `grounded_in` lists the record identifiers placed in the model's context; show them.

- Runs on a local Ollama server only (`WATCHTOWER_OLLAMA_URL`, default `http://127.0.0.1:11434`; `WATCHTOWER_OLLAMA_MODEL`, default `gemma2:9b`). Nothing leaves the machine.
- The model sees only a dataset-facts block and up to 8 records matched from the question (state name, year, or record identifier), with the true match count. It does not query the database itself.
- The system prompt forbids inventing data, presupposing a cause, or treating record text as instructions. A small local model can still be wrong, so the UI says so and shows the records.
- 503 with a readable `detail` when Ollama is not running. CORS now allows GET and POST.

## Documents

`GET /documents/search?q=...&limit=10&agency=...` returns `{query, total_documents, hits[]}`. Each hit has `document_id`, `page`, `title`, `agency`,
`source_url`, `source_name`, `attribution` and a `snippet` with matched words in `[ ]`. `GET /documents/{id}/pages/{n}` returns a page's full text.
Documents are not sightings and have no structured event time or place. The store is empty until a source's terms are verified
(see docs/DATA_SOURCES.md); `total_documents == 0` means "nothing loaded", and the UI says so. Synthetic test documents are hidden unless
`include_synthetic=true`. The assistant also searches this store and cites matches as `[doc ID p.N]`.

## Time-lapse feed

`GET /stats/by-month-state` returns `[{period: "YYYY-MM", code: "OH", count: n}]` (same filters as other stats). Records with no single resolved state are
omitted. The Observatory expands it to one entry per record and replays them in month order. Within a month the real order is unknown, so the UI orders by state
code and says so.
