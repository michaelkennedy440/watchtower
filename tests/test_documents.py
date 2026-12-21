import pytest
from fastapi.testclient import TestClient

from app.documents import DocumentRefused, add_document, fts_query
from app.main import create_app
from app.models import Source


def _src(s, name="synth_docs", synthetic=True, status="synthetic"):
    src = Source(name=name, license_status=status, is_synthetic=synthetic, attribution="SYNTHETIC TEST FIXTURE")
    s.add(src)
    s.commit()
    return src


@pytest.fixture
def docs(session_factory):
    with session_factory() as s:
        src = _src(s)
        add_document(s, src, "D1", "Synthetic memo", ["The radar returned a faint echo over the harbor.", "Weather balloon launched at noon."],
                     agency="TestAgency", allow_synthetic=True)
        add_document(s, src, "D2", "Synthetic note", ["Nothing of interest."], agency="Other", allow_synthetic=True)
    return session_factory


def test_search_finds_page_and_cites_it(docs):
    c = TestClient(create_app(docs))
    r = c.get("/documents/search", params={"q": "balloon", "include_synthetic": True}).json()
    assert r["total_documents"] == 2 and len(r["hits"]) == 1
    h = r["hits"][0]
    assert (h["page"], h["title"], h["agency"]) == (2, "Synthetic memo", "TestAgency") and "[balloon]" in h["snippet"]


def test_synthetic_hidden_by_default(docs):
    r = TestClient(create_app(docs)).get("/documents/search", params={"q": "balloon"}).json()
    assert r["hits"] == [] and r["total_documents"] == 0


def test_agency_filter_and_page_fetch(docs):
    c = TestClient(create_app(docs))
    assert c.get("/documents/search", params={"q": "echo", "agency": "Other", "include_synthetic": True}).json()["hits"] == []
    p = c.get("/documents/1/pages/1").json()
    assert "radar" in p["text"] and p["page_count"] == 2
    assert c.get("/documents/1/pages/9").status_code == 404


def test_query_syntax_cannot_inject():
    assert fts_query('balloon" OR text:* NEAR(') == '"balloon" AND "OR" AND "text" AND "NEAR"'
    assert fts_query("!!") is None


def test_rights_gate(session_factory):
    with session_factory() as s:
        real = _src(s, "real_unverified", synthetic=False, status="unverified")
        with pytest.raises(DocumentRefused):
            add_document(s, real, "X", "t", ["p"])
        syn = _src(s, "syn2")
        with pytest.raises(DocumentRefused):
            add_document(s, syn, "X", "t", ["p"])


def test_duplicate_external_id_skipped(docs):
    with docs() as s:
        src = s.query(Source).first()
        assert add_document(s, src, "D1", "again", ["p"], allow_synthetic=True) is None
