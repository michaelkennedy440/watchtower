import json
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ingest.base import SourceAdapter
from app.ingest.dedupe import content_hash, fingerprint
from app.ingest.normalize import RejectError, normalize
from app.models import IngestRun, RawRecord, Rejection, Sighting, Source


class IngestRefused(RuntimeError):
    pass


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def run_ingest(session: Session, adapter: SourceAdapter, *, allow_synthetic: bool = False) -> IngestRun:
    if adapter.is_synthetic:
        if not allow_synthetic:
            raise IngestRefused("synthetic adapters may only run in tests (allow_synthetic=True)")
    elif adapter.license_status != "verified":
        raise IngestRefused(
            f"source {adapter.name!r} license_status={adapter.license_status!r}; see docs/DATA_SOURCES.md"
        )

    source = session.scalar(select(Source).where(Source.name == adapter.name))
    if source is None:
        source = Source(
            name=adapter.name, url=adapter.url, license=adapter.license,
            license_status="synthetic" if adapter.is_synthetic else adapter.license_status,
            attribution=adapter.attribution,
            is_synthetic=adapter.is_synthetic,
        )
        session.add(source)
        session.flush()

    run = IngestRun(source_id=source.id, started_at=_now(), status="running")
    session.add(run)
    session.commit()  # source + run survive a failed ingest, so failures are logged

    try:
        for raw in adapter.fetch():
            run.n_read += 1
            h = content_hash(raw)
            if session.scalar(
                select(RawRecord.id).where(RawRecord.source_id == source.id, RawRecord.content_hash == h)
            ):
                run.n_duplicate += 1
                continue
            rid = adapter.record_id(raw)
            rec = RawRecord(
                source_id=source.id, run_id=run.id, source_record_id=rid,
                raw_json=json.dumps(raw, sort_keys=True, ensure_ascii=False), content_hash=h,
            )
            session.add(rec)
            session.flush()
            try:
                cand = adapter.to_candidate(raw)
                n = normalize(cand)
            except RejectError as e:
                run.n_rejected += 1
                session.add(Rejection(run_id=run.id, raw_record_id=rec.id, source_record_id=rid, reason=str(e)[:300]))
                continue
            fp = fingerprint(n)
            twin = session.scalar(
                select(Sighting.id)
                .where(Sighting.fingerprint == fp, Sighting.source_id != source.id, Sighting.duplicate_of_id.is_(None))
                .order_by(Sighting.id)
            )
            if twin:
                run.n_linked += 1
            session.add(Sighting(
                raw_record_id=rec.id, source_id=source.id, observed_at=n.observed_at, tz_known=n.tz_known,
                time_precision=n.time_precision, latitude=n.latitude, longitude=n.longitude,
                geo_precision=n.geo_precision, city=n.city, region=n.region, country=n.country, state_code=n.state_code,
                shape_raw=n.shape_raw, shape=n.shape, duration_seconds=n.duration_seconds,
                duration_raw=n.duration_raw, description=n.description, fingerprint=fp,
                duplicate_of_id=twin, source_url=cand.source_url,
                verification_status=cand.verification_status, origin=cand.origin, quality_flags=",".join(dict.fromkeys(n.flags)),
            ))
            session.flush()
            run.n_inserted += 1
        if adapter.excluded:
            run.n_excluded = sum(adapter.excluded.values())
            run.exclusion_note = json.dumps(
                {"counts": adapter.excluded, "reasons": getattr(adapter, "exclusion_reasons", {})}, sort_keys=True
            )
        run.status = "completed"
    except Exception:
        session.rollback()
        run = session.get(IngestRun, run.id)
        run.status = "failed"
        raise
    finally:
        run.finished_at = _now()
        session.commit()
    return run
