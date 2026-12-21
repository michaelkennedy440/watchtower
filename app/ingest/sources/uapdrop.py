"""UAPDrop open dataset (CC BY 4.0 compilation). See docs/DATA_SOURCES.md.

The CSV aggregates several upstream archives. The CC BY grant covers UAPDrop's compilation; it cannot
grant rights UAPDrop does not hold in upstream content. Only archives whose reuse we have reviewed are
ingested; everything else is counted and skipped (never stored).
"""
import csv
import re
from collections import Counter
from pathlib import Path

from app.ingest.base import Candidate, SourceAdapter

# source_key -> verification status. Allowlist: anything not listed is excluded.
ALLOWED = {"us_nara_bluebook": "vetted_government_archive"}
EXCLUDE_REASONS = {
    "fr_cnes_geipan": "GEIPAN legal notice prohibits reproduction/derivative works; Etalab status unconfirmed",
    "hatch": "privately compiled database with community/periodical sources; no rights basis for reuse",
    "uk_national_archives": "UK re-use terms (OGL) not verified by us",
}
_BOILERPLATE = "Project Blue Book file-unit record from National Archives catalog."
_MONTH_TITLE = re.compile(r",\s*(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{4}(?:\s*-\s*Incident Number:.*)?\s*$")


class UAPDropAdapter(SourceAdapter):
    name = "UAPDrop"
    url = "https://www.uapdrop.com/data.html"
    license = "CC BY 4.0 (compiled dataset)"
    license_status = "verified"
    attribution = 'UAPDrop. "UAP Sightings Open Dataset." https://www.uapdrop.com/data.html (CC BY 4.0)'

    def __init__(self, csv_path: str | Path):
        self.csv_path = Path(csv_path)
        self.excluded: dict = {}

    def fetch(self):
        skipped: Counter = Counter()
        with open(self.csv_path, encoding="utf-8", newline="") as fh:
            for row in csv.DictReader(fh):
                key = row.get("source_key", "")
                if key in ALLOWED:
                    yield row
                else:
                    skipped[key or "<blank>"] += 1
        self.excluded = dict(skipped)
        self.exclusion_reasons = {k: EXCLUDE_REASONS.get(k, "source not reviewed for reuse") for k in skipped}

    def record_id(self, raw):
        return raw.get("external_id") or None

    def to_candidate(self, raw):
        summary = (raw.get("summary") or "").strip()
        flags: list[str] = []
        boiler = summary.startswith(_BOILERPLATE)
        if boiler:
            flags.append("description_boilerplate")  # catalog stub, not a witness account
        title = raw.get("title") or ""
        month = bool(_MONTH_TITLE.search(title))
        prec = (raw.get("coordinate_precision") or "").strip().lower()
        if prec:
            geo = prec
        elif "approximate" in summary.lower():
            geo, flags = "region", flags + ["coords_approximate_state_level"]
        else:
            geo, flags = "unspecified", flags + ["coords_precision_unspecified"]
        loc = raw.get("location_name") or ""
        region = None
        if "," in loc:  # "City, State" -> split on the last comma
            loc, region = (x.strip() for x in loc.rsplit(",", 1))
        return Candidate(
            occurred=raw.get("observed_at"), city=loc, region=region, country=raw.get("country_code"),
            latitude=raw.get("latitude"), longitude=raw.get("longitude"),
            description=None if boiler else summary or None,
            time_precision="month" if month else None, geo_precision=geo, flags=flags,
            source_url=(raw.get("source_url") or None), verification_status=ALLOWED.get(raw.get("source_key")),
            origin=raw.get("source_key"),
        )
