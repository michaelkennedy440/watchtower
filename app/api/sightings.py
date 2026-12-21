import json
from datetime import datetime, time, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import SightingFilters, filters, get_db
from app.models import IngestRun, RawRecord, Sighting, Source
from app.schemas import IngestRunOut, SightingDetail, SightingOut, SightingPage, SourceOut

router = APIRouter()


def apply_filters(stmt, f: SightingFilters):
    stmt = stmt.join(Source, Source.id == Sighting.source_id)
    if not f.include_synthetic:
        stmt = stmt.where(Source.is_synthetic.is_(False))
    if not f.include_duplicates:
        stmt = stmt.where(Sighting.duplicate_of_id.is_(None))
    if f.start:
        # Month-precision records cover the whole month, so they match if the month overlaps the range.
        month_start = datetime.combine(f.start.replace(day=1), time.min)
        stmt = stmt.where(or_(
            Sighting.observed_at >= datetime.combine(f.start, time.min),
            and_(Sighting.time_precision == "month", Sighting.observed_at >= month_start),
        ))
    if f.end:
        stmt = stmt.where(Sighting.observed_at < datetime.combine(f.end, time.min) + timedelta(days=1))
    if f.country:
        stmt = stmt.where(func.lower(Sighting.country) == f.country.lower())
    if f.region:
        stmt = stmt.where(func.lower(Sighting.region) == f.region.lower())
    if f.state:
        stmt = stmt.where(Sighting.state_code == f.state.upper())
    if f.shape:
        stmt = stmt.where(Sighting.shape == f.shape.lower())
    if f.source:
        stmt = stmt.where(Source.name == f.source)
    if f.origin:
        stmt = stmt.where(Sighting.origin == f.origin)
    if f.min_duration is not None:
        stmt = stmt.where(Sighting.duration_seconds >= f.min_duration)
    if f.max_duration is not None:
        stmt = stmt.where(Sighting.duration_seconds <= f.max_duration)
    for col, lo, hi in ((Sighting.latitude, f.min_lat, f.max_lat), (Sighting.longitude, f.min_lon, f.max_lon)):
        if lo is not None:
            stmt = stmt.where(col >= lo)
        if hi is not None:
            stmt = stmt.where(col <= hi)
    return stmt


def attributions(db: Session, f: SightingFilters) -> list[str]:
    """Credit lines (e.g. CC BY) for every source present in the filtered result set."""
    stmt = apply_filters(select(Source.attribution).select_from(Sighting).distinct(), f)
    return sorted(a for a in db.scalars(stmt) if a)


@router.get("/sightings", response_model=SightingPage)
def list_sightings(
    f: SightingFilters = Depends(filters),
    limit: int = Query(50, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    total = db.scalar(apply_filters(select(func.count(Sighting.id)), f))
    rows = db.scalars(
        apply_filters(select(Sighting).options(selectinload(Sighting.raw_record)), f).order_by(Sighting.observed_at, Sighting.id).limit(limit).offset(offset)
    ).all()
    return SightingPage(attribution=attributions(db, f), total=total, limit=limit, offset=offset, items=[SightingOut.model_validate(r) for r in rows])


@router.get("/sightings/{sighting_id}", response_model=SightingDetail)
def get_sighting(sighting_id: int, db: Session = Depends(get_db)):
    s = db.get(Sighting, sighting_id)
    if s is None:
        raise HTTPException(404, "sighting not found")
    raw = db.get(RawRecord, s.raw_record_id)
    base = SightingOut.model_validate(s).model_dump()
    return SightingDetail(
        **base, source=SourceOut.model_validate(s.source),
        raw_record=json.loads(raw.raw_json), ingest_run_id=raw.run_id,
    )


@router.get("/sources", response_model=list[SourceOut])
def list_sources(db: Session = Depends(get_db)):
    return db.scalars(select(Source).order_by(Source.id)).all()


@router.get("/ingest/runs", response_model=list[IngestRunOut])
def ingest_runs(limit: int = Query(50, ge=1, le=500), db: Session = Depends(get_db)):
    return db.scalars(select(IngestRun).order_by(IngestRun.id.desc()).limit(limit)).all()
