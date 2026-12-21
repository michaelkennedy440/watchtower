from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import SightingFilters, filters, get_db
from app.api.sightings import apply_filters
from app.models import IngestRun, Sighting, Source

from app.schemas import Meta

router = APIRouter()

ENUMS = {
    "time_precision": {
        "month": "only year+month known; observed_at is the 1st of the month, not an event day",
        "day": "calendar date known; time of day unknown (observed_at is 00:00)",
        "minute": "date and time known; see tz_known for UTC vs local wall clock",
    },
    "geo_precision": {
        "point": "coordinates as reported for the event",
        "city": "city centroid",
        "region": "approximate region/state-level coordinates; not the event site",
        "unspecified": "coordinates present but source did not state their precision",
        "country": "country only",
        "null": "no usable coordinates",
    },
}


def _frac(n: int, total: int) -> float:
    return round(n / total, 4) if total else 0.0


@router.get("/meta", response_model=Meta)
def meta(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    """Dataset description for UI: sources + attribution, coverage, field completeness, caveats."""
    base = lambda *cols: apply_filters(select(*cols), f)  # noqa: E731
    total, first, last = db.execute(base(func.count(Sighting.id), func.min(Sighting.observed_at), func.max(Sighting.observed_at))).one()
    count = lambda col: db.scalar(base(func.count(col)))  # noqa: E731
    group = lambda col: {  # noqa: E731
        str(k): n for k, n in db.execute(base(col, func.count(Sighting.id)).group_by(col).order_by(func.count(Sighting.id).desc())).all()
    }
    by_time, by_geo = group(Sighting.time_precision), group(Sighting.geo_precision)
    shape_known = total - (db.scalar(base(func.count(Sighting.id)).where(Sighting.shape == "unknown")) or 0)
    completeness = {
        "coordinates": _frac(count(Sighting.latitude), total),
        "state_code": _frac(count(Sighting.state_code), total),
        "description": _frac(count(Sighting.description), total),
        "shape_known": _frac(shape_known, total),
        "duration": _frac(count(Sighting.duration_seconds), total),
        "source_url": _frac(count(Sighting.source_url), total),
        "time_of_day": _frac(by_time.get("minute", 0), total),
    }
    sources = []
    for s in db.scalars(select(Source).order_by(Source.id)):
        if not f.include_synthetic and s.is_synthetic:
            continue
        origins = {str(k): n for k, n in db.execute(base(Sighting.origin, func.count(Sighting.id)).where(Sighting.source_id == s.id).group_by(Sighting.origin)).all()}
        sources.append({
            "id": s.id, "name": s.name, "url": s.url, "license": s.license, "license_status": s.license_status,
            "is_synthetic": s.is_synthetic, "attribution": s.attribution,
            "record_count": sum(origins.values()), "origins": origins,
        })
    caveats = ["Counts of reports are not evidence of any particular cause."]
    if by_time.get("month"):
        caveats.append(f"{by_time['month']} records have month-only dates; do not analyse by day or time of day.")
    approx = total - by_geo.get("point", 0)
    if total and approx:
        caveats.append(f"{approx} records have approximate or unspecified locations; use state/region counts, not point maps.")
    if total and completeness["shape_known"] < 0.1:
        caveats.append("Shape is unknown for nearly all records in this selection.")
    if total and completeness["description"] < 0.5:
        caveats.append("Most records have no narrative description (archive catalog entries).")
    last_run = db.scalars(select(IngestRun).order_by(IngestRun.id.desc()).limit(1)).first()
    return {
        "api_version": "0.2.0",
        "sources": sources,
        "coverage": {
            "records": total, "earliest": first, "latest": last,
            "by_time_precision": by_time, "by_geo_precision": by_geo,
            "countries": group(Sighting.country), "us_states_covered": len(
                db.scalars(base(Sighting.state_code).where(Sighting.state_code.is_not(None)).distinct()).all()),
            "field_completeness": completeness,
        },
        "enums": ENUMS,
        "caveats": caveats,
        "last_ingest": None if last_run is None else {"id": last_run.id, "finished_at": last_run.finished_at, "status": last_run.status},
    }
