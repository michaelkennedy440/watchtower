from app.analysis.explainers.aircraft import AircraftProximityExplainer
from app.analysis.explainers.base import Explainer


def default_explainers() -> list[Explainer]:
    # Providers are added here once a data source's license is verified (see docs/DATA_SOURCES.md).
    return [AircraftProximityExplainer(provider=None)]
