from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse

from app.analysis.registry import default_explainers
from app.api import analysis, chat, documents, meta, sightings, stats
from app.chat.ollama import OllamaClient
from app.config import get_settings
from app.db import make_engine, make_session_factory, migrate

DESCRIPTION = (
    "Analytics over publicly reported aerial phenomena. A report is a witness account or archive entry, "
    "not evidence of any particular cause. Check `time_precision` and `geo_precision` before analysing dates or places."
)


def create_app(session_factory=None, explainers=None, cors_origins=None, chat_client=None) -> FastAPI:
    app = FastAPI(title="WATCHTOWER", description=DESCRIPTION, version="0.2.0")
    if session_factory is None:
        url = get_settings().database_url
        migrate(url)
        session_factory = make_session_factory(make_engine(url))
    app.add_middleware(
        CORSMiddleware, allow_origins=list(get_settings().cors_origins if cors_origins is None else cors_origins),
        allow_methods=["GET", "POST"], allow_headers=["*"],
    )
    app.state.session_factory = session_factory
    app.state.explainers = default_explainers() if explainers is None else explainers
    s = get_settings()
    app.state.chat_client = chat_client or OllamaClient(s.ollama_url, s.ollama_model)
    @app.get("/", include_in_schema=False)
    def root():
        return RedirectResponse("/docs")

    app.include_router(sightings.router)
    app.include_router(stats.router)
    app.include_router(meta.router)
    app.include_router(analysis.router)
    app.include_router(chat.router)
    app.include_router(documents.router)
    return app


def __getattr__(name):  # `uvicorn app.main:app` builds the app lazily; tests import create_app only
    if name == "app":
        return create_app()
    raise AttributeError(name)
