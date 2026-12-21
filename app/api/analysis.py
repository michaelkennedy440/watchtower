from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.analysis import population as pop
from app.analysis.schemas import ExplainOut, ExplainerReadiness, FindingOut, PerCapita, Readiness, RequirementOut, Seasonality
from app.api.deps import SightingFilters, filters, get_db
from app.api.sightings import apply_filters, attributions
from app.geo import STATES
from app.models import Sighting
from app.schemas import SightingOut

router = APIRouter(prefix="")

NOTE = (
    "Explainers check conventional explanations. 'no_match' and 'insufficient_data' are not findings about the cause, "
    "and a 'candidate' shows consistency, not identification."
)
STAT_CAVEATS = [
    "Reports cluster in publicity waves, so they are not independent: p-values are anti-conservative. Treat results as descriptive.",
    "Patterns can reflect who reported and where reports were collected (e.g. military installations), not the underlying events.",
]


@router.get("/analysis/readiness", response_model=Readiness)
def readiness(request: Request, f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    """Which explainers can run on the selected records, and why the rest cannot."""
    rows = db.execute(
        apply_filters(select(Sighting.time_precision, Sighting.geo_precision, Sighting.tz_known, func.count(Sighting.id)), f)
        .group_by(Sighting.time_precision, Sighting.geo_precision, Sighting.tz_known)
    ).all()
    total = sum(n for *_, n in rows)
    out = []
    for ex in request.app.state.explainers:
        eligible, reasons = 0, Counter()
        for tp, gp, tz, n in rows:
            unmet = ex.requires.reasons_unmet(tp, gp, bool(tz))
            if unmet:
                for r in unmet:
                    reasons[r] += n
            else:
                eligible += n
        out.append(ExplainerReadiness(
            name=ex.name, description=ex.description, requires=RequirementOut(**vars(ex.requires)),
            provider_configured=ex.provider_configured, eligible=eligible, ineligible=total - eligible,
            ineligible_reasons=dict(reasons), can_run=eligible > 0 and ex.provider_configured,
        ))
    return Readiness(total=total, explainers=out, note=NOTE)


@router.get("/sightings/{sighting_id}/explain", response_model=ExplainOut)
def explain(sighting_id: int, request: Request, db: Session = Depends(get_db)):
    s = db.get(Sighting, sighting_id)
    if s is None:
        raise HTTPException(404, "sighting not found")
    findings = [FindingOut(**vars(ex.check(s))) for ex in request.app.state.explainers]
    return ExplainOut(
        sighting_id=s.id, observed_display=SightingOut.model_validate(s).observed_display, findings=findings, note=NOTE
    )


@router.get("/analysis/seasonality", response_model=Seasonality)
def seasonality(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    rows = db.execute(
        apply_filters(
            select(func.strftime("%Y", Sighting.observed_at), func.strftime("%m", Sighting.observed_at), func.count(Sighting.id)), f
        ).group_by(func.strftime("%Y", Sighting.observed_at), func.strftime("%m", Sighting.observed_at))
    ).all()
    res = pop.seasonality({(int(y), int(m)): n for y, m, n in rows})
    res.setdefault("total", 0)
    caveats = list(STAT_CAVEATS)
    if res["status"] == "ok":
        caveats.append("Use ratio_ci95 (resampled by whole years) rather than p_value to judge a month; a ratio whose interval includes 1 is not distinguishable from flat.")
        caveats.append("Expected counts spread each year's total across months by days; month-level dates are sufficient for this test.")
    return Seasonality(**res, caveats=caveats, attribution=attributions(db, f))


@router.get("/analysis/per-capita", response_model=PerCapita)
def per_capita(f: SightingFilters = Depends(filters), db: Session = Depends(get_db)):
    """Reports per 100,000 person-years by US state (census population, interpolated between census years)."""
    rows = db.execute(
        apply_filters(select(Sighting.state_code, func.strftime("%Y", Sighting.observed_at), func.count(Sighting.id)), f)
        .where(Sighting.country == "US", Sighting.state_code.is_not(None))
        .group_by(Sighting.state_code, func.strftime("%Y", Sighting.observed_at))
    ).all()
    res = pop.per_capita({(s, int(y)): n for s, y, n in rows})
    for r in res.get("items", []):
        r["name"] = STATES[r["code"]]
    caveats = STAT_CAVEATS + [
        "Population is interpolated linearly between decennial census counts (US Census Bureau apportionment data).",
        "Only records naming a single state are included; unresolved records are excluded.",
        "Rates use the years that have any records in the selection; narrow start/end to compare like periods.",
    ]
    return PerCapita(**res, caveats=caveats, attribution=attributions(db, f))
