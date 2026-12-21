from dataclasses import dataclass
from datetime import date

from fastapi import Query, Request


def get_db(request: Request):
    with request.app.state.session_factory() as session:
        yield session


@dataclass
class SightingFilters:
    start: date | None
    end: date | None
    country: str | None
    region: str | None
    state: str | None
    shape: str | None
    source: str | None
    origin: str | None
    min_duration: float | None
    max_duration: float | None
    min_lat: float | None
    max_lat: float | None
    min_lon: float | None
    max_lon: float | None
    include_duplicates: bool
    include_synthetic: bool


def filters(
    start: date | None = Query(None, description="observed on/after (inclusive)"),
    end: date | None = Query(None, description="observed on/before (inclusive)"),
    country: str | None = None,
    region: str | None = None,
    state: str | None = Query(None, min_length=2, max_length=2, description="US state, USPS code e.g. OH"),
    shape: str | None = None,
    source: str | None = Query(None, description="source name"),
    origin: str | None = Query(None, description="upstream archive within an aggregator source"),
    min_duration: float | None = Query(None, ge=0, description="seconds"),
    max_duration: float | None = Query(None, ge=0, description="seconds"),
    min_lat: float | None = Query(None, ge=-90, le=90),
    max_lat: float | None = Query(None, ge=-90, le=90),
    min_lon: float | None = Query(None, ge=-180, le=180),
    max_lon: float | None = Query(None, ge=-180, le=180),
    include_duplicates: bool = Query(False, description="include probable cross-source duplicates"),
    include_synthetic: bool = Query(False, description="include synthetic test sources"),
) -> SightingFilters:
    return SightingFilters(**{k: v for k, v in locals().items()})
