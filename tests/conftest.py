import pytest
from fastapi.testclient import TestClient

from app.db import make_engine, make_session_factory, migrate
from app.ingest.runner import run_ingest
from app.main import create_app
from tests.synthetic_adapter import SyntheticAdapter


@pytest.fixture
def session_factory(tmp_path):
    """Isolated throwaway database per test, built by the real Alembic migrations. Never the real DB path."""
    url = f"sqlite:///{tmp_path / 'test.db'}"
    migrate(url)
    engine = make_engine(url)
    yield make_session_factory(engine)
    engine.dispose()


@pytest.fixture
def seeded(session_factory):
    with session_factory() as s:
        run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        run_ingest(s, SyntheticAdapter("synth_b"), allow_synthetic=True)
    return session_factory


@pytest.fixture
def client(seeded):
    return TestClient(create_app(seeded))
