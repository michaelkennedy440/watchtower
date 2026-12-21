from fastapi.testclient import TestClient

from app.main import create_app


def test_allowed_origin_gets_cors_header(session_factory):
    c = TestClient(create_app(session_factory, cors_origins=["http://localhost:5173"]))
    r = c.get("/meta", headers={"Origin": "http://localhost:5173"})
    assert r.headers["access-control-allow-origin"] == "http://localhost:5173"


def test_unlisted_origin_gets_no_header(session_factory):
    c = TestClient(create_app(session_factory, cors_origins=["http://localhost:5173"]))
    assert "access-control-allow-origin" not in c.get("/meta", headers={"Origin": "https://evil.example"}).headers


def test_preflight_is_get_only(session_factory):
    c = TestClient(create_app(session_factory, cors_origins=["http://localhost:5173"]))
    h = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET"}
    assert c.options("/sightings", headers=h).status_code == 200
    h["Access-Control-Request-Method"] = "DELETE"
    assert c.options("/sightings", headers=h).status_code == 400


def test_env_override(monkeypatch):
    from app.config import get_settings
    monkeypatch.setenv("WATCHTOWER_CORS_ORIGINS", "https://a.example, https://b.example")
    assert get_settings().cors_origins == ("https://a.example", "https://b.example")


def test_root_redirects_to_docs(session_factory):
    r = TestClient(create_app(session_factory)).get("/", follow_redirects=False)
    assert r.status_code == 307 and r.headers["location"] == "/docs"
