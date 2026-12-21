from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import SightingFilters, filters, get_db
from app.api.sightings import apply_filters, attributions
from app.geo import STATES
from app.models import Sighting
from app.schemas import CountRow, MonthStateRow, RegionRow, RegionStats, Summary

router = APIRouter(prefix="/stats")

NOTE = "Counts are of reports (or archive entries), not evidence of any particular cause."


def _group(db: Session, f: SightingFilters, expr) -> list[CountRow]:
    stmt = apply_filters(select(expr.label("k"), func.count(Sighting.id).label("n")), f)
    rows = db.execute(stmt.group_by("k").order_by(func.count(Sighting.id).desc(), "k")).all()
    return [CountRow(key=None if k is None else str(k), count=n) for k, n in rows]


@router.get("/summary", response_model=Summary)
def summary(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    total, first, last, with_geo = db.execute(
        apply_filters(
            select(func.count(Sighting.id), func.min(Sighting.observed_at), func.max(Sighting.observed_at),
                   func.count(Sighting.latitude)), f)
    ).one()
    return {
        "total": total, "earliest": first, "latest": last, "with_coordinates": with_geo,
        "by_time_precision": {r.key: r.count for r in _group(db, f, Sighting.time_precision)},
        "by_geo_precision": {str(r.key): r.count for r in _group(db, f, Sighting.geo_precision)},
        "attribution": attributions(db, f),
        "note": NOTE,
    }


@router.get("/by-year", response_model=list[CountRow])
def by_year(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    rows = _group(db, f, func.strftime("%Y", Sighting.observed_at))  # PostgreSQL: extract(year ...)
    return sorted(rows, key=lambda r: r.key or "")


@router.get("/by-month-state", response_model=list[MonthStateRow])
def by_month_state(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    """Counts per month and US state for time-lapse views. Records with no resolved state are omitted here (see /by-region `unresolved`)."""
    month = func.strftime("%Y-%m", Sighting.observed_at)  # PostgreSQL: to_char(observed_at, 'YYYY-MM')
    stmt = apply_filters(select(month, Sighting.state_code, func.count(Sighting.id)), f).where(
        Sighting.country == "US", Sighting.state_code.is_not(None)
    ).group_by(month, Sighting.state_code).order_by(month)
    return [MonthStateRow(period=m, code=c, count=n) for m, c, n in db.execute(stmt).all()]


@router.get("/by-shape", response_model=list[CountRow])
def by_shape(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    return _group(db, f, Sighting.shape)


@router.get("/by-country", response_model=list[CountRow])
def by_country(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    return _group(db, f, Sighting.country)


@router.get("/by-region", response_model=RegionStats)
def by_region(
    f: SightingFilters = Depends(filters),
    sort: str = Query("count", pattern="^(count|name)$"),
    db: Session = Depends(get_db),
):
    """US state-level counts. `unresolved` records name no single state; they are counted, never assigned."""
    stmt = apply_filters(
        select(Sighting.state_code, func.count(Sighting.id), func.min(Sighting.observed_at), func.max(Sighting.observed_at),
               func.avg(Sighting.latitude), func.avg(Sighting.longitude)),
        f,
    ).where(Sighting.country == "US").group_by(Sighting.state_code)
    rows = db.execute(stmt).all()
    total = sum(r[1] for r in rows)
    items = [
        RegionRow(code=c, name=STATES[c], count=n, share=round(n / total, 4), earliest=lo, latest=hi,
                  mean_latitude=None if la is None else round(la, 4), mean_longitude=None if lo_ is None else round(lo_, 4))
        for c, n, lo, hi, la, lo_ in rows if c
    ]
    items.sort(key=(lambda r: (-r.count, r.name)) if sort == "count" else (lambda r: r.name))
    resolved = sum(r.count for r in items)
    return RegionStats(
        country="US", total=total, resolved=resolved, unresolved=total - resolved, items=items,
        attribution=attributions(db, f),
        note="Grouped by the state named in the record, not by mapped coordinates. " + NOTE,
    )
