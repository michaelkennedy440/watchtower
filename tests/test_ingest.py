import json

import pytest
from sqlalchemy import func, select

from app.ingest.base import SourceAdapter
from app.ingest.runner import IngestRefused, run_ingest
from app.models import IngestRun, RawRecord, Rejection, Sighting, Source
from tests.synthetic_adapter import SyntheticAdapter


def test_counts_and_rejections(session_factory):
    with session_factory() as s:
        run = run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        assert (run.n_read, run.n_inserted, run.n_duplicate, run.n_rejected) == (9, 5, 1, 3)
        assert run.status == "completed" and run.finished_at
        reasons = " ".join(s.scalars(select(Rejection.reason)))
        assert "missing date" in reasons and "future" in reasons and "unparseable" in reasons


def test_rerun_is_idempotent(session_factory):
    with session_factory() as s:
        run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        run2 = run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        assert (run2.n_inserted, run2.n_rejected, run2.n_duplicate) == (0, 0, 9)
        assert s.scalar(select(func.count(Sighting.id))) == 5
        assert s.scalar(select(func.count(IngestRun.id))) == 2


def test_raw_preserved_even_when_rejected(session_factory):
    with session_factory() as s:
        run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        raw = s.scalar(select(RawRecord).where(RawRecord.source_record_id == "A6"))
        assert json.loads(raw.raw_json)["when"] == "not a date"
        assert s.scalar(select(Sighting.id).where(Sighting.raw_record_id == raw.id)) is None
        assert s.scalar(select(Rejection.raw_record_id).where(Rejection.source_record_id == "A6")) == raw.id


def test_provenance_chain(session_factory):
    with session_factory() as s:
        run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        sg = s.scalar(select(Sighting).join(RawRecord).where(RawRecord.source_record_id == "A1"))
        assert sg.raw_record.run_id and sg.source.is_synthetic
        assert json.loads(sg.raw_record.raw_json)["text"] == "SYNTHETIC  steady   light"  # original untouched
        assert sg.description == "SYNTHETIC steady light"  # normalized copy cleaned


def test_cross_source_link_not_delete(seeded):
    with seeded() as s:
        a1 = s.scalar(select(Sighting).join(RawRecord).where(RawRecord.source_record_id == "A1"))
        b1 = s.scalar(select(Sighting).join(RawRecord).where(RawRecord.source_record_id == "B1"))
        assert b1.duplicate_of_id == a1.id and a1.duplicate_of_id is None
        assert s.scalar(select(func.count(Sighting.id))) == 7  # nothing deleted


def test_quality_flags_stored(session_factory):
    with session_factory() as s:
        run_ingest(s, SyntheticAdapter("synth_a"), allow_synthetic=True)
        a4 = s.scalar(select(Sighting).join(RawRecord).where(RawRecord.source_record_id == "A4"))
        assert a4.latitude is None and "coords_out_of_range" in a4.quality_flags
        assert a4.shape == "other" and a4.duration_seconds == 5400 and a4.tz_known


def test_synthetic_refused_by_default(session_factory):
    with session_factory() as s, pytest.raises(IngestRefused):
        run_ingest(s, SyntheticAdapter("synth_a"))


def test_unverified_real_source_refused(session_factory):
    class Real(SyntheticAdapter):
        is_synthetic = False
        license_status = "unverified"

    with session_factory() as s, pytest.raises(IngestRefused):
        run_ingest(s, Real("synth_a"), allow_synthetic=True)
    with session_factory() as s:
        assert s.scalar(select(func.count(Source.id))) == 0


def test_failed_run_is_logged(session_factory):
    class Boom(SyntheticAdapter):
        def fetch(self):
            yield {"id": "X1", "when": "2001-01-01"}
            raise RuntimeError("network down")

    with session_factory() as s:
        with pytest.raises(RuntimeError):
            run_ingest(s, Boom("synth_a"), allow_synthetic=True)
        run = s.scalar(select(IngestRun))
        assert run.status == "failed" and run.finished_at
        assert s.scalar(select(func.count(Sighting.id))) == 0
