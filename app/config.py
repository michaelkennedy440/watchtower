import os
from dataclasses import dataclass


@dataclass(frozen=True)
class Settings:
    # SQLite for local dev; swap for postgresql+psycopg://... later (same SQLAlchemy models).
    database_url: str = "sqlite:///./data/watchtower.db"
    # Browser origins allowed to call the API (read-only). Override with a comma-separated list.
    cors_origins: tuple[str, ...] = (
        "http://localhost:3000", "http://127.0.0.1:3000", "http://localhost:5173", "http://127.0.0.1:5173",
    )


def get_settings() -> Settings:
    origins = os.environ.get("WATCHTOWER_CORS_ORIGINS")
    return Settings(
        database_url=os.environ.get("WATCHTOWER_DATABASE_URL", Settings.database_url),
        cors_origins=tuple(o.strip() for o in origins.split(",") if o.strip()) if origins else Settings.cors_origins,
    )
