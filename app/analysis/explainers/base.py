from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Protocol

from app.analysis.precision import Requirement
from app.models import Sighting

# insufficient_data: record too imprecise | unavailable: no data provider configured
# no_match: checked, nothing found       | candidate: a conventional source is consistent with the report
# There is deliberately no "unexplained" status: absence of a match is not a finding about the cause.
STATUSES = ("insufficient_data", "unavailable", "no_match", "candidate")


@dataclass
class Finding:
    explainer: str
    status: str
    summary: str
    evidence: list[dict] = field(default_factory=list)
    limitations: list[str] = field(default_factory=list)
    data_provenance: str | None = None


class Explainer(ABC):
    """A conventional explanation that can be checked against a sighting. Evidence-first: no opaque scores."""

    name: str
    description: str
    requires: Requirement

    @property
    @abstractmethod
    def provider_configured(self) -> bool: ...

    def check(self, s: Sighting) -> Finding:
        unmet = self.requires.reasons_unmet(s.time_precision, s.geo_precision, s.tz_known)
        if unmet:
            return Finding(self.name, "insufficient_data", "Record is too imprecise for this check: " + "; ".join(unmet))
        if not self.provider_configured:
            return Finding(self.name, "unavailable", "No data provider is configured for this explainer.")
        return self.explain(s)

    @abstractmethod
    def explain(self, s: Sighting) -> Finding:
        """Called only when the record meets `requires` and a provider is configured."""


class AircraftProvider(Protocol):
    name: str
    license: str

    def nearby(self, lat: float, lon: float, when_utc, radius_km: float) -> list[dict]:
        """Return flights near the point/time as dicts with at least id, distance_km, altitude_m."""
