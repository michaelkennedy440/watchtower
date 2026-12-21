# WATCHTOWER data sources

**Policy:** no real data is ingested until a source's permitted use is established in writing and its
status below is `VERIFIED`. The ingestion runner enforces this (`license_status == "verified"`).
A report in any dataset is a witness account, not evidence of any particular cause.

Research date: 2026-12-19. Many primary pages returned 403/404 to automated fetch, so several
items below are **not verified** and must be checked by a human in a browser.

| Source | Status | Format | Notes |
|---|---|---|---|
| UAPDrop open dataset | **VERIFIED for the Project Blue Book subset only** | CSV / JSON | See section below. |
| NUFORC | PROHIBITED WITHOUT WRITTEN LICENSE | Web Data Bank, no bulk download | Terms of Service (read 2026-12-21, last updated 2026-08-19, pasted by the project owner). Scraping or harvesting the Materials, including the whole database and any record or field, is barred without express written consent. Redistributing any collection or derivative (CSV, JSON, SQL dumps, embeddings) is barred. Personal, non-commercial viewing only. A narrow standing permission exists for identified search and AI crawlers (documented user agent, robots.txt honored, public pages only, no bulk export, no redistribution); we do not rely on it. Licensing requests, including bulk and research access, go to support@nuforc.org and are effective only if granted in a signed writing. |
| NUFORC mirrors (Kaggle, planetsig/ufo-reports, HF kcimc/NUFORC) | PROHIBITED | CSV | NUFORC's Terms bar obtaining or republishing any third-party copy of the Materials, and say a mirror's unenforced status does not authorize downstream use. Do not ingest. |
| Project Blue Book (NARA) | UNVERIFIED, likely permitted | PDF/TIF scans + catalog JSON metadata | US government records are normally public domain, but NARA notes some items carry copyright restrictions and gives no explicit license statement. No structured sightings table: would need OCR/transcription. Verify NARA rights statement manually. |
| GEIPAN (France/CNES) | PROHIBITED as written | Two CSVs (cases, testimonies) | Legal notice excludes reproduction, extraction and derivative works outside narrow private/educational use. Possible Etalab 2.0 licensing is unconfirmed. Ask CNES/GEIPAN. |
| MUFON | NOT VERIFIED | n/a | Terms page not retrievable. |
| UK National Archives DEFE 24 | NOT VERIFIED | Redacted scans | Probably Open Government Licence, not read. Scans only. |
| Black Vault | NOT VERIFIED | n/a | Terms page not retrievable. |

No CC0 / CC-BY / OGL structured sightings dataset was found.

## Manual follow-ups (human)
1. Send the NUFORC licensing request below to support@nuforc.org and wait for a signed written license. Do not scrape; their site blocks automated access and the Terms prohibit it.
2. Ask CNES/GEIPAN whether the CSVs are under Licence Ouverte (Etalab 2.0).
3. Read NARA's rights statement for the UAP bulk download.
4. Check nationalarchives.gov.uk re-use terms for DEFE 24; check MUFON terms.

## Test data
`tests/fixtures/synthetic_sightings.json` is fabricated for tests only. It is labeled synthetic in the
file, in the `source` table (`is_synthetic`, `license_status="synthetic"`), and lives only in tests.
The runner refuses synthetic adapters unless `allow_synthetic=True`, which only tests pass, and
only against temporary databases. The API hides synthetic sources unless `include_synthetic=true`.

## UAPDrop open dataset (verified 2026-12-19)
- Page: https://www.uapdrop.com/data.html. CSV: `https://www.uapdrop.com/rest/v1/public/sightings.csv`
  (28,314 rows, 11.7 MB, sha256 `7e6e2151f47b113d6943e1a58a7842d53abdf0782e2bed8a7f018afc0becd025`, retrieved 2026-12-19).
- License statement (data.html): "The compiled dataset is released under CC BY 4.0 — free to share and adapt with attribution to
  UAPDrop. The underlying government records remain in the public domain under their originating archives' terms."
- terms.html s.7: the sighting dataset "is separately available as a free download under CC BY 4.0, and that release is unaffected by
  these terms." The same terms bar scraping and re-hosting of *site* content beyond ordinary use. We use only the published CSV
  and do not scrape.
- **Attribution (required):** UAPDrop. "UAP Sightings Open Dataset." https://www.uapdrop.com/data.html (CC BY 4.0). Stored in
  `source.attribution` and returned by `/sources`.
- **Scope limit:** CC BY covers UAPDrop's compilation. It cannot grant rights UAPDrop does not hold in upstream content. The CSV mixes four
  upstream archives, so we ingest by allowlist (`app/ingest/sources/uapdrop.py`):

| Upstream (`source_key`) | Rows | Decision | Reason |
|---|---|---|---|
| `us_nara_bluebook` | 7,468 | **INGESTED** | US National Archives file-unit catalog records. UAPDrop states they are public domain. NARA's own rights statement is not verified by us (NARA notes some items carry copyright restrictions). We take only catalog metadata, not scans. |
| `fr_cnes_geipan` | 2,719 | excluded | GEIPAN's legal notice prohibits reproduction and derivative works. UAPDrop's CC BY cannot override that. |
| `hatch` | 18,116 | excluded | Privately compiled database drawing on periodicals and community sources. No rights basis for reuse. |
| `uk_national_archives` | 11 | excluded | UK re-use terms (OGL) not verified by us. Re-add after checking. |

- Any `source_key` not on the allowlist is excluded by default and counted in `ingest_run.exclusion_note`. Excluded rows are never stored
  in the database. The downloaded CSV in `data/raw/` is git-ignored and must not be redistributed.
- **Media:** the CSV has no media columns. The JSON's media set is not used (no license stated for it).

### What the Blue Book records actually are (read before analysing)
- They are catalog entries for case file units, not witness narratives. 7,456 of 7,468 summaries are an identical boilerplate stub,
  so `description` is stored as null (original kept in the raw record) with flag `description_boilerplate`.
- Dates are month-level: day is always 01 in the source. Stored with `time_precision="month"`. Do not analyse by day or time of day.
- Coordinates are "approximate state-level coordinates" per the source's own text (2,456 distinct points for 7,468 records), geocoded by UAPDrop
  from the title, not by the witness. Stored as `geo_precision="region"`. Do not cluster or map them as locations of events.
  `coordinate_precision` is blank in the CSV for all rows. 12 records with custom narratives have `geo_precision="unspecified"`.
- Shape and duration are not present in the source (shape = `unknown`, duration null).
- UAPDrop states records are "reproduced from public sources without independent verification". `verification_status` is
  `vetted_government_archive` (UAPDrop's category for government sources), which means a genuine archive record, not a verified sighting.

## US Census Bureau state population (reference data, retrieved 2026-12-21)
- File: `https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment.csv` (decennial resident population
  by state, 1910-2020). US Census Bureau data are US government works. Stored as `app/reference/us_state_population.csv`
  (50 states + DC x 12 census years). Used only for per-capita rates; populations between census years are linear interpolations.
- Not verified: Census's explicit reuse statement. Raw download is in git-ignored `data/raw/census/`.

## NUFORC licensing request (draft, not sent)

Send to: support@nuforc.org (the Terms' address for "bulk data access and research licensing"). Permission counts only if NUFORC replies
with a writing signed by an authorized representative. Do not ingest, crawl or download NUFORC data, or any mirror of it, before that.
Fill the bracketed fields first.

Design consequence of the Terms: even with a license, plan to keep NUFORC records on the local database only. Public hosting of records,
or publishing a dataset or embeddings, would need explicit permission, and the email asks for it.

**Subject:** Research license request: non-commercial open-source analysis of NUFORC reports

Hello,

I'm [your name], the developer of WATCHTOWER, a free, open-source tool that organizes publicly released reports of unidentified aerial
phenomena and checks them against conventional explanations (weather, aircraft, satellites). Code: https://github.com/michaelkennedy440/watchtower.
It assumes no report has an unusual cause, and it makes no claim that an unexplained report is evidence of one.

Your Terms of Service say requests for bulk data access and research licensing go to this address, so I'm requesting a written research
license. I have not scraped, downloaded or stored any NUFORC data, and I won't without your signed permission.

What I'd like to do:
- Load NUFORC report fields (date, time, location, shape, duration, summary) into a private local database for search and analysis.
- Show each report with credit to NUFORC and a link to its entry on your site.
- Check each report's time and place against public weather, aircraft and satellite records.

What I'd commit to:
- Non-commercial use only: no ads, paid tiers or sale of data.
- Credit to NUFORC wherever a report appears, in the wording you prefer.
- No witness names, emails or other contact details, even if present in the data.
- No redistribution of the data in any form: no datasets, dumps or embeddings, and no uploading to repositories. The repository contains code only.
- Removing any or all NUFORC data promptly if you ask.

Could you tell me:
1. Whether you will grant a research license, and on what conditions?
2. How I should obtain the data. I would rather receive an export from you than harvest your site.
3. How you want NUFORC credited.
4. Whether I may publish aggregate results (for example, counts per year or per state), and whether I may ever show individual records on a publicly hosted version, or must keep them local.

Thank you for keeping this archive open. I'm glad to answer questions or show you the project.

[Your name]
[Your email]
