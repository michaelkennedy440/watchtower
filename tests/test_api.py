def test_synthetic_hidden_by_default(client):
    assert client.get("/sightings").json()["total"] == 0
    assert client.get("/stats/summary").json()["total"] == 0


def get(client, path, **params):
    return client.get(path, params={"include_synthetic": True, **params})


def test_list_and_duplicates(client):
    assert get(client, "/sightings").json()["total"] == 6  # 7 minus linked B1
    assert get(client, "/sightings", include_duplicates=True).json()["total"] == 7


def test_filters(client):
    assert get(client, "/sightings", country="ca").json()["total"] == 1
    assert get(client, "/sightings", shape="disk").json()["total"] == 1
    assert get(client, "/sightings", start="2001-05-03", end="2001-05-03").json()["total"] == 1
    assert get(client, "/sightings", min_duration=3600).json()["total"] == 2
    assert get(client, "/sightings", min_lat=39, max_lat=40, min_lon=-90, max_lon=-88).json()["total"] == 2
    assert get(client, "/sightings", source="SYNTHETIC-synth_b").json()["total"] == 1


def test_paging(client):
    p = get(client, "/sightings", limit=2, offset=2).json()
    assert p["total"] == 6 and len(p["items"]) == 2
    assert client.get("/sightings", params={"limit": 0}).status_code == 422


def test_detail_includes_raw_and_provenance(client):
    item = get(client, "/sightings", country="ca").json()["items"][0]
    d = client.get(f"/sightings/{item['id']}").json()
    assert d["raw_record"]["id"] == "B2" and d["source"]["is_synthetic"] and d["ingest_run_id"]
    assert client.get("/sightings/99999").status_code == 404


def test_stats(client):
    years = {r["key"]: r["count"] for r in get(client, "/stats/by-year").json()}
    assert years["2001"] == 1 and years["1999"] == 1 and sum(years.values()) == 6
    shapes = {r["key"]: r["count"] for r in get(client, "/stats/by-shape").json()}
    assert shapes["disk"] == 1 and shapes["unknown"] == 1
    assert {r["key"] for r in get(client, "/stats/by-country").json()} >= {"US", "CA"}
    s = get(client, "/stats/summary").json()
    assert s["total"] == 6 and "not evidence" in s["note"]


def test_ingest_log_and_sources(client):
    runs = client.get("/ingest/runs").json()
    assert len(runs) == 2 and runs[1]["n_rejected"] == 3
    assert all(s["is_synthetic"] for s in client.get("/sources").json())
