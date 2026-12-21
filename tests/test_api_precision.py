from pathlib import Path

import pytest
from alembic import command
from fastapi.testclient import TestClient

from app.db import alembic_config, migrate
from app.ingest.runner import run_ingest
from app.ingest.sources.uapdrop import UAPDropAdapter
from app.main import create_app

FIX = Path(__file__).parent / "fixtures" / "synthetic_uapdrop.csv"


@pytest.fixture
def uclient(session_factory):
    with session_factory() as s:
        run_ingest(s, UAPDropAdapter(FIX))
    return TestClient(create_app(session_factory))


def one(client, **params):
    items = client.get("/sightings", params=params).json()["items"]
    return items


def test_migrations_match_models(tmp_path):
    url = f"sqlite:///{tmp_path / 'm.db'}"
    migrate(url)
    command.check(alembic_config(url))  # raises if models drift from migrations


def test_precision_fields(uclient):
    (s,) = [i for i in one(uclient) if i["observed_display"] == "1960-05"]
    assert s["time_precision"] == "month" and s["observed_period_end"] == "1960-05-31"
    assert s["time_of_day_known"] is False and s["location_is_approximate"] is True
    assert s["state_code"] == "IL" and s["geo_precision"] == "region"
    day = [i for i in one(uclient) if i["observed_display"] == "1962-03-17"][0]
    assert day["time_precision"] == "day" and day["observed_period_end"] == "1962-03-17"


def test_month_records_match_overlapping_ranges(uclient):
    assert len(one(uclient, start="1960-05-15", end="1960-05-31")) == 1  # May 1960 overlaps
    assert len(one(uclient, start="1960-06-01", end="1960-06-30")) == 0
    assert len(one(uclient, end="1960-04-30", start="1960-04-01")) == 0


def test_state_filter_and_attribution(uclient):
    page = uclient.get("/sightings", params={"state": "oh"}).json()
    assert page["total"] == 1 and "CC BY 4.0" in page["attribution"][0]


def test_by_region(uclient):
    r = uclient.get("/stats/by-region").json()
    assert (r["total"], r["resolved"], r["unresolved"]) == (4, 2, 2)
    assert {(i["code"], i["name"], i["count"]) for i in r["items"]} == {("IL", "Illinois", 1), ("OH", "Ohio", 1)}
    assert abs(sum(i["share"] for i in r["items"]) - 0.5) < 1e-6  # shares are of the full total
    assert "not evidence" in r["note"] and r["attribution"]


def test_by_region_ignores_non_us(client):  # synthetic fixture includes a CA record
    r = client.get("/stats/by-region", params={"include_synthetic": True}).json()
    assert r["total"] == 5 and r["country"] == "US"


def test_summary_precision_counts(uclient):
    s = uclient.get("/stats/summary").json()
    assert s["by_time_precision"] == {"month": 3, "day": 1} and s["attribution"]
    assert s["by_geo_precision"] == {"region": 1, "unspecified": 2, "None": 1}


def test_meta(uclient):
    m = uclient.get("/meta").json()
    assert m["sources"][0]["attribution"] and m["sources"][0]["origins"] == {"us_nara_bluebook": 4}
    c = m["coverage"]
    assert c["records"] == 4 and c["by_time_precision"]["month"] == 3
    assert c["field_completeness"]["time_of_day"] == 0.0 and c["field_completeness"]["shape_known"] == 0.0
    text = " ".join(m["caveats"])
    assert "month-only" in text and "approximate" in text and "not evidence" in text
    assert set(m["enums"]) == {"time_precision", "geo_precision"}


def test_meta_hides_synthetic_by_default(client):
    m = client.get("/meta").json()
    assert m["sources"] == [] and m["coverage"]["records"] == 0


def test_region_mean_coordinates_and_identifier(uclient):
    r = uclient.get("/stats/by-region").json()
    il = [i for i in r["items"] if i["code"] == "IL"][0]
    assert il["mean_latitude"] == 39.8 and il["mean_longitude"] == -89.6
    ids = {i["source_record_id"] for i in uclient.get("/sightings").json()["items"]}
    assert "SYNTH-BB-1" in ids
    assert uclient.get("/meta").json()["coverage"]["field_completeness"]["coordinates"] >= 0


def test_by_month_state_sums_to_resolved_us_records(client):
    rows = client.get("/stats/by-month-state", params={"include_synthetic": True}).json()
    regions = client.get("/stats/by-region", params={"include_synthetic": True}).json()
    resolved = sum(r["count"] for r in regions["items"])
    assert rows and sum(r["count"] for r in rows) == resolved
    assert all(len(r["period"]) == 7 and len(r["code"]) == 2 for r in rows)
    assert [r["period"] for r in rows] == sorted(r["period"] for r in rows)
