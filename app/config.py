import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    # SQLite for local dev; swap for postgresql+psycopg://... later (same SQLAlchemy models).
    database_url: str = "sqlite:///./data/watchtower.db"
    # Browser origins allowed to call the API (read-only). Override with a comma-separated list.
    cors_origins: tuple[str, ...] = (
        "http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173",
    )    # Local Ollama server and model for the assistant. Nothing is sent off the machine.
    ollama_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "gemma2:9b"


def get_settings() -> Settings:
    origins = os.environ.get("WATCHTOWER_CORS_ORIGINS")
    return Settings(
        database_url=os.environ.get("WATCHTOWER_DATABASE_URL", Settings.database_url),
        ollama_url=os.environ.get("WATCHTOWER_OLLAMA_URL", Settings.ollama_url),
        ollama_model=os.environ.get("WATCHTOWER_OLLAMA_MODEL", Settings.ollama_model),
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) if origins else Settings.cors_origins,
    )
