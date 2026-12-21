# WATCHTOWER data sources

**Policy:** no real data is ingested until a source's permitted use is established in writing and its
status below is `VERIFIED`. The ingestion runner enforces this (`license_status == "verified"`).
A report in any dataset is a witness account, not evidence of any particular cause.

Research date: 2026-12-19. Many primary pages returned 403/404 to automated fetch, so several
items below are **not verified** and must be checked by a human in a browser.

| Source | Status | Format | Notes |
|---|---|---|---|
| UAPDrop open dataset | **VERIFIED for the Project Blue Book subset only** | CSV / JSON | See section below. |
| NUFORC | NEEDS PERMISSION | Web Data Bank, no bulk download found | Terms (search snippet, page not read) bar "scraping, extracting, or otherwise harvesting" for any purpose. Submitters retain ownership. Contact NUFORC for written permission. |
| NUFORC mirrors (Kaggle, planetsig/ufo-reports, HF kcimc/NUFORC) | UNCLEAR, treat as NEEDS PERMISSION | CSV | planetsig repo has no license. A mirror license cannot grant rights the mirror author does not hold. Not valid as permission. |
| Project Blue Book (NARA) | UNVERIFIED, likely permitted | PDF/TIF scans + catalog JSON metadata | US government records are normally public domain, but NARA notes some items carry copyright restrictions and gives no explicit license statement. No structured sightings table: would need OCR/transcription. Verify NARA rights statement manually. |
| GEIPAN (France/CNES) | PROHIBITED as written | Two CSVs (cases, testimonies) | Legal notice excludes reproduction, extraction and derivative works outside narrow private/educational use. Possible Etalab 2.0 licensing is unconfirmed. Ask CNES/GEIPAN. |
| MUFON | NOT VERIFIED | n/a | Terms page not retrievable. |
| UK National Archives DEFE 24 | NOT VERIFIED | Redacted scans | Probably Open Government Licence, not read. Scans only. |
| Black Vault | NOT VERIFIED | n/a | Terms page not retrievable. |

No CC0 / CC-BY / OGL structured sightings dataset was found.

## Manual follow-ups (human)
1. Read nuforc.org/terms/ and /databank/ in a browser; email NUFORC to request written permission.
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

## NUFORC permission request (draft, not sent)

Status: no NUFORC data has been ingested. On 2026-12-21 an automated fetch of nuforc.org/terms/ and /contact/ returned HTTP 403, so the
current terms and the contact address are still unread. Before sending: read nuforc.org/terms/ in a browser, find the data/research
contact on the site, and fill the bracketed fields. If the terms offer a formal data-request process, use that instead of this email.

**Subject:** Request for permission to use NUFORC report data in a non-commercial open-source research project

Hello,

I'm [your name], the developer of WATCHTOWER, a free, open-source tool that collects publicly released reports of unidentified aerial
phenomena and compares them against conventional explanations (weather, aircraft, satellites). The code is at
https://github.com/michaelkennedy440/watchtower. It does not assume any report has an unusual cause, and it makes no claim that an
unexplained report is evidence of one.

I'd like your written permission to use NUFORC report data in it. I have not collected or stored any NUFORC data, and I won't until
you reply.

What I'd like to do:
- Load NUFORC reports (date, time, location, shape, duration, summary) into a local database and show them in a search and analysis interface.
- Keep each report attributed to NUFORC, with a link back to the original entry on your site.
- Check each report's time and place against public weather, aircraft and satellite records to see which have a conventional explanation.

What I'd commit to:
- Non-commercial use only. No ads, no paid tiers, no sale of the data.
- Attribution to NUFORC wherever a report appears, in the wording you prefer.
- No names, email addresses or other contact details, even if present in the data.
- Removing any report or all NUFORC data promptly if you ask.
- Not redistributing your raw data files. If you want derived statistics shared, I'll ask first.

Could you tell me:
1. Whether you grant permission for this use, and under what conditions?
2. Whether there is a bulk export or preferred way to get the data, rather than copying pages one by one?
3. How you'd like NUFORC credited?
4. Whether I may publish aggregate results (for example, reports per year or per state)?

Thank you for maintaining this archive. I'm happy to answer questions or share the project.

[Your name]
[Your email]
