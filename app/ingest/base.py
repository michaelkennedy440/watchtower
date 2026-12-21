from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Iterable


@dataclass
class Candidate:
    """Loosely typed, source-agnostic view of one raw record. Normalization happens later."""

    occurred: str | None = None
    city: str | None = None
    region: str | None = None
    country: str | None = None
    latitude: Any = None
    longitude: Any = None
    shape: str | None = None
    duration: str | None = None
    description: str | None = None
    # Optional hints a source knows better than generic parsing.
    time_precision: str | None = None  # month | day | minute
    geo_precision: str | None = None  # city | region | unspecified ...
    flags: list[str] = field(default_factory=list)
    source_url: str | None = None
    verification_status: str | None = None
    origin: str | None = None  # upstream archive within an aggregator


class SourceAdapter(ABC):
    """One subclass per dataset. Only this layer knows a source's field names."""

    name: str
    url: str | None = None
    license: str | None = None
    # "verified" only after permitted use is documented in docs/DATA_SOURCES.md.
    license_status: str = "unverified"
    is_synthetic: bool = False
    attribution: str | None = None  # required credit line (e.g. CC BY)
    excluded: dict | None = None  # {reason: count} for records skipped for rights reasons

    @abstractmethod
    def fetch(self) -> Iterable[dict]:
        """Yield raw records as received (dicts of JSON-serializable values)."""

    @abstractmethod
    def record_id(self, raw: dict) -> str | None:
        """Source's own identifier for the record, if any."""

    @abstractmethod
    def to_candidate(self, raw: dict) -> Candidate:
        """Map source fields onto Candidate. No cleaning here."""
