from app.analysis.explainers.base import AircraftProvider, Explainer, Finding
from app.analysis.precision import Requirement
from app.models import Sighting


class AircraftProximityExplainer(Explainer):
    name = "aircraft_proximity"
    description = "Were known flights within a radius of the reported point around the reported time?"
    requires = Requirement(time_precision="minute", geo_precision="point", tz_known=True)

    def __init__(self, provider: AircraftProvider | None = None, radius_km: float = 25.0):
        self.provider = provider
        self.radius_km = radius_km

    @property
    def provider_configured(self) -> bool:
        return self.provider is not None

    def explain(self, s: Sighting) -> Finding:
        flights = self.provider.nearby(s.latitude, s.longitude, s.observed_at, self.radius_km)
        limits = [
            "Proximity does not establish that the aircraft was the observed object.",
            "Coverage gaps in the flight data (e.g. military, low altitude, no transponder) mean no match is inconclusive.",
            f"Search radius {self.radius_km} km; report time precision is to the minute.",
        ]
        prov = f"{self.provider.name} ({self.provider.license})"
        if not flights:
            return Finding(self.name, "no_match", "No flights found in the search window.", [], limits, prov)
        flights = sorted(flights, key=lambda f: f["distance_km"])
        return Finding(
            self.name, "candidate", f"{len(flights)} flight(s) within {self.radius_km} km; nearest {flights[0]['distance_km']} km.",
            flights, limits, prov,
        )
