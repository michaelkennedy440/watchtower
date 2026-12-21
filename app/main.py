from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.analysis.registry import default_explainers
from app.api import analysis, meta, sightings, stats
from app.config import get_settings
from app.db import make_engine, make_session_factory, migrate

DESCRIPTION = (
    "Analytics over publicly reported aerial phenomena. A report is a witness account or archive entry, "
    "not evidence of any particular cause. Check `time_precision` and `geo_precision` before analysing dates or places."
)


def create_app(session_factory=None, explainers=None, cors_origins=None) -> FastAPI:
    app = FastAPI(title="WATCHTOWER", description=DESCRIPTION, version="0.2.0")
    if session_factory is None:
        url = get_settings().database_url
        migrate(url)
        session_factory = make_session_factory(make_engine(url))
    app.add_middleware(
        CORSMiddleware, allow_origins=list(get_settings().cors_origins if cors_origins is None else cors_origins),
        allow_methods=["GET"], allow_headers=["*"],
    )
    app.state.session_factory = session_factory
    app.state.explainers = default_explainers() if explainers is None else explainers
    @app.get("/", include_in_schema=False)
    def root():
        return RedirectResponse("/docs")

    app.include_router(sightings.router)
    app.include_router(stats.router)
    app.include_router(meta.router)
    app.include_router(analysis.router)
    return app


def __getattr__(name):  # `uvicorn app.main:app` builds the app lazily; tests import create_app only
    if name == "app":
        return create_app()
    raise AttributeError(name)
