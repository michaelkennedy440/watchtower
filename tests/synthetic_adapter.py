"""Synthetic adapter. Lives under tests/ so it can never be registered as a real source."""
import json
from pathlib import Path

from app.ingest.base import Candidate, SourceAdapter

FIXTURE = Path(__file__).parent / "fixtures" / "synthetic_sightings.json"


class SyntheticAdapter(SourceAdapter):
    license = "synthetic test data"
    license_status = "synthetic"
    is_synthetic = True

    def __init__(self, key: str, records: list[dict] | None = None):
        self.name = f"SYNTHETIC-{key}"
        self.key = key
        self._records = records

    def fetch(self):
        return self._records if self._records is not None else json.loads(FIXTURE.read_text("utf-8"))[self.key]

    def record_id(self, raw):
        return raw.get("id")

    def to_candidate(self, raw):
        return Candidate(
            occurred=raw.get("when"), city=raw.get("city"), region=raw.get("state"), country=raw.get("country"),
            latitude=raw.get("lat"), longitude=raw.get("lon"), shape=raw.get("shape"),
            duration=raw.get("dur"), description=raw.get("text"),
        )
