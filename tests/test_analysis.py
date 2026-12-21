import math
from datetime import datetime

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.analysis.explainers.aircraft import AircraftProximityExplainer
from app.analysis.population import chi2_sf, per_capita, population, seasonality
from app.analysis.precision import Requirement
from app.ingest.runner import run_ingest
from app.ingest.sources.uapdrop import UAPDropAdapter
from app.main import create_app
from app.models import Sighting
from tests.synthetic_adapter import SyntheticAdapter
from tests.test_api_precision import FIX


class SyntheticFlights:
    """SYNTHETIC provider for tests. Returns fabricated flights; never used outside tests."""

    name, license = "SYNTHETIC flights", "synthetic"

    def __init__(self, flights):
        self.flights, self.calls = flights, []

    def nearby(self, lat, lon, when_utc, radius_km):
        self.calls.append((lat, lon, when_utc, radius_km))
        return self.flights


def test_chi2_matches_known_critical_values():
    assert chi2_sf(19.675, 11) == pytest.approx(0.05, abs=1e-4)
    assert chi2_sf(24.725, 11) == pytest.approx(0.01, abs=1e-4)
    assert chi2_sf(4.0, 2) == pytest.approx(math.exp(-2), abs=1e-9)


def test_requirement_reasons():
    r = Requirement("minute", "point", True)
    assert r.reasons_unmet("minute", "point", True) == []
    assert len(r.reasons_unmet("month", "region", False)) == 3
    assert r.reasons_unmet("minute", None, True) and "no usable coordinates" in r.reasons_unmet("minute", None, True)[0]


def test_seasonality_uniform_and_skewed():
    # Reports exactly proportional to days -> chi2 ~ 0 and p ~ 1
    import calendar
    uni = {(1960, m): 31 * calendar.monthrange(1960, m)[1] for m in range(1, 13)}
    u = seasonality(uni)
    assert u["status"] == "ok" and u["chi2"] < 1e-6 and u["p_value"] > 0.99 and u["effect_size"] == 0
    skew = dict(uni)
    skew[(1960, 7)] *= 3
    s = seasonality(skew)
    assert s["months"][6]["ratio"] > 2 and s["p_value"] < 1e-6
    assert seasonality({(1960, 1): 5})["status"] == "insufficient_data"


def test_seasonality_controls_for_year_volume():
    # Year A is 10x busier than year B but both are flat across months: no seasonality.
    import calendar
    c = {}
    for y, scale in ((1950, 10), (1951, 1)):
        for m in range(1, 13):
            c[(y, m)] = scale * 30 * calendar.monthrange(y, m)[1]
    assert seasonality(c)["chi2"] < 1e-6


def test_population_interpolation():
    assert population("OH", 1950) == 7946627
    assert population("OH", 1955) == pytest.approx((7946627 + 9706397) / 2)
    assert population("OH", 1905) is None and population("XX", 1950) is None


def test_per_capita_math():
    # Two states, equal counts; the smaller state must have the higher rate.
    r = per_capita({("OH", 1950): 50, ("WY", 1950): 50})
    rows = {x["code"]: x for x in r["items"]}
    assert rows["WY"]["rate_per_100k_person_years"] > rows["OH"]["rate_per_100k_person_years"]
    expected = 50 / population("OH", 1950) * 1e5
    assert rows["OH"]["rate_per_100k_person_years"] == pytest.approx(expected, abs=1e-3)
    assert rows["OH"]["ci95"][0] < rows["OH"]["rate_per_100k_person_years"] < rows["OH"]["ci95"][1]
    assert per_capita({("OH", 1905): 30})["status"] == "insufficient_data"
    assert per_capita({("OH", 1950): 3})["items"][0]["ci95"] is None  # too few for normal approx


@pytest.fixture
def mixed(session_factory):
    """Real adapter (month precision) plus synthetic minute/point records with known UTC time."""
    with session_factory() as s:
        run_ingest(s, UAPDropAdapter(FIX))
        run_ingest(s, SyntheticAdapter("synth_a", [
            {"id": "P1", "when": "2010-01-02T03:04:05Z", "city": "X", "state": "OH", "country": "US", "lat": 40.0, "lon": -83.0, "text": "SYNTHETIC precise"},
            {"id": "P2", "when": "2011-06-01 10:00", "city": "Y", "state": "OH", "country": "US", "lat": 40.1, "lon": -83.1, "text": "SYNTHETIC local time"},
        ]), allow_synthetic=True)
    return session_factory


def client_with(factory, flights=None):
    prov = None if flights is None else SyntheticFlights(flights)
    return TestClient(create_app(factory, [AircraftProximityExplainer(prov)])), prov


def sid(factory, rid):
    from app.models import RawRecord
    with factory() as s:
        return s.scalar(select(Sighting.id).join(RawRecord).where(RawRecord.source_record_id == rid))


def test_readiness_counts_and_reasons(mixed):
    c, _ = client_with(mixed, [])
    r = c.get("/analysis/readiness", params={"include_synthetic": True}).json()
    ex = r["explainers"][0]
    assert r["total"] == 6 and ex["eligible"] == 1 and ex["ineligible"] == 5  # only P1 (UTC, minute, point)
    assert ex["provider_configured"] is True and ex["can_run"] is True
    assert any("timezone unknown" in k for k in ex["ineligible_reasons"])
    assert "not findings about the cause" in r["note"]


def test_readiness_without_provider_cannot_run(mixed):
    c, _ = client_with(mixed, None)
    ex = c.get("/analysis/readiness", params={"include_synthetic": True}).json()["explainers"][0]
    assert ex["eligible"] == 1 and ex["provider_configured"] is False and ex["can_run"] is False


def test_explain_statuses(mixed):
    flights = [{"id": "SYN2", "distance_km": 12.5, "altitude_m": 9000}, {"id": "SYN1", "distance_km": 3.2, "altitude_m": 3000}]
    c, prov = client_with(mixed, flights)
    imprecise = c.get(f"/sightings/{sid(mixed, 'SYNTH-BB-1')}/explain").json()
    assert imprecise["findings"][0]["status"] == "insufficient_data" and prov.calls == []  # provider never queried
    local = c.get(f"/sightings/{sid(mixed, 'P2')}/explain").json()["findings"][0]
    assert local["status"] == "insufficient_data" and "timezone" in local["summary"]
    ok = c.get(f"/sightings/{sid(mixed, 'P1')}/explain").json()
    f = ok["findings"][0]
    assert f["status"] == "candidate" and [e["id"] for e in f["evidence"]] == ["SYN1", "SYN2"]  # nearest first
    assert any("does not establish" in x for x in f["limitations"]) and "synthetic" in f["data_provenance"]
    assert prov.calls[0][2] == datetime(2010, 1, 2, 3, 4, 5) and prov.calls[0][3] == 25.0


def test_explain_no_match_and_unavailable(mixed):
    c, _ = client_with(mixed, [])
    assert c.get(f"/sightings/{sid(mixed, 'P1')}/explain").json()["findings"][0]["status"] == "no_match"
    c2, _ = client_with(mixed, None)
    assert c2.get(f"/sightings/{sid(mixed, 'P1')}/explain").json()["findings"][0]["status"] == "unavailable"
    assert c2.get("/sightings/99999/explain").status_code == 404


def test_no_unexplained_status_exists():
    from app.analysis.explainers.base import STATUSES
    assert not any("unexplained" in s for s in STATUSES)


def test_default_app_has_no_provider(session_factory):
    c = TestClient(create_app(session_factory))
    ex = c.get("/analysis/readiness").json()["explainers"][0]
    assert ex["provider_configured"] is False and ex["can_run"] is False


def test_seasonality_endpoint_small_sample_refused(mixed):
    c, _ = client_with(mixed)
    r = c.get("/analysis/seasonality").json()
    assert r["status"] == "insufficient_data" and r["total"] == 4 and r["caveats"] and r["attribution"]


def test_per_capita_endpoint(mixed):
    c, _ = client_with(mixed)
    r = c.get("/analysis/per-capita").json()
    # fixture years: 1960 (IL), 1949 (OH) -> state rows computed, names attached
    assert r["status"] == "ok" and {i["code"] for i in r["items"]} == {"IL", "OH"}
    assert all(i["name"] and i["ci95"] is None for i in r["items"])
    assert any("interpolated" in x for x in r["caveats"])


def test_seasonality_bootstrap_ci_reflects_clustering():
    import calendar
    uni = {(y, m): 30 * calendar.monthrange(y, m)[1] for y in range(1950, 1960) for m in range(1, 13)}
    u = seasonality(uni)
    assert all(m["ratio_ci95"][0] <= 1 <= m["ratio_ci95"][1] for m in u["months"])
    # One wave year puts all of its excess in July: pooled ratio is high, but the interval must be wide and reach ~1.
    wave = dict(uni)
    for m in range(1, 13):
        wave[(1955, m)] = 5 * 30 * calendar.monthrange(1955, m)[1] if m != 7 else 40 * 30 * 31
    s = seasonality(wave)["months"][6]
    assert s["ratio"] > 1.5 and s["ratio_ci95"][0] < s["ratio"] < s["ratio_ci95"][1]
    assert s["ratio_ci95"][1] - s["ratio_ci95"][0] > 0.5
    # Genuine seasonality in every year: July is high in all of them, so the interval excludes 1.
    steady = {(y, m): (3 if m == 7 else 1) * 30 * calendar.monthrange(y, m)[1] for y in range(1950, 1960) for m in range(1, 13)}
    j = seasonality(steady)["months"][6]
    assert j["ratio_ci95"][0] > 1.5
