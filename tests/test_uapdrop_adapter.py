import json
from pathlib import Path

from sqlalchemy import func, select

from app.ingest.runner import run_ingest
from app.ingest.sources import REGISTRY
from app.ingest.sources.uapdrop import UAPDropAdapter
from app.models import RawRecord, Sighting, Source

FIX = Path(__file__).parent / "fixtures" / "synthetic_uapdrop.csv"  # SYNTHETIC rows in UAPDrop's layout


def ingest(session_factory):
    with session_factory() as s:
        run = run_ingest(s, UAPDropAdapter(FIX))
    return run


def by_id(s, rid):
    return s.scalar(select(Sighting).join(RawRecord).where(RawRecord.source_record_id == rid))


def test_registered_and_verified():
    assert REGISTRY["uapdrop"] is UAPDropAdapter and UAPDropAdapter.license_status == "verified"


def test_only_allowlisted_archives_ingested(session_factory):
    run = ingest(session_factory)
    assert (run.n_read, run.n_inserted, run.n_rejected, run.n_excluded) == (5, 4, 1, 3)
    note = json.loads(run.exclusion_note)
    assert note["counts"] == {"fr_cnes_geipan": 1, "hatch": 1, "mystery_feed": 1}
    assert "prohibits" in note["reasons"]["fr_cnes_geipan"] and "not reviewed" in note["reasons"]["mystery_feed"]
    with session_factory() as s:  # excluded rows are never stored, even as raw
        assert s.scalar(select(func.count(RawRecord.id))) == 5
        assert s.scalar(select(func.count(RawRecord.id)).where(RawRecord.source_record_id.like("SYNTH-FR%"))) == 0


def test_month_precision_and_approximate_coords(session_factory):
    ingest(session_factory)
    with session_factory() as s:
        b1 = by_id(s, "SYNTH-BB-1")
        assert b1.time_precision == "month" and not b1.tz_known
        assert b1.geo_precision == "region"
        assert {"date_month_precision", "coords_approximate_state_level", "description_boilerplate"} <= set(b1.quality_flags.split(","))
        assert b1.description is None  # catalog stub, original kept in raw record
        assert "approximate state-level" in json.loads(b1.raw_record.raw_json)["summary"]


def test_provenance_fields_preserved(session_factory):
    ingest(session_factory)
    with session_factory() as s:
        b1 = by_id(s, "SYNTH-BB-1")
        assert b1.source_url == "https://example.invalid/synth/1"
        assert b1.origin == "us_nara_bluebook" and b1.verification_status == "vetted_government_archive"
        src = s.scalar(select(Source))
        assert "CC BY 4.0" in src.attribution and src.license_status == "verified" and not src.is_synthetic


def test_custom_narrative_day_precision_and_unspecified_coords(session_factory):
    ingest(session_factory)
    with session_factory() as s:
        b2 = by_id(s, "SYNTH-BB-2")
        assert b2.time_precision == "day" and b2.description == "SYNTHETIC custom narrative about a light"
        assert b2.geo_precision == "unspecified" and "coords_precision_unspecified" in b2.quality_flags


def test_bad_coords_and_missing_date(session_factory):
    ingest(session_factory)
    with session_factory() as s:
        b3 = by_id(s, "SYNTH-BB-3")
        assert b3.latitude is None and "coords_out_of_range" in b3.quality_flags
        assert by_id(s, "SYNTH-BB-4") is None


def test_rerun_idempotent(session_factory):
    ingest(session_factory)
    run2 = ingest(session_factory)
    assert (run2.n_inserted, run2.n_duplicate) == (0, 5)  # incl. the rejected row, kept as raw


def test_incident_number_suffix_still_month_and_region_split(session_factory):
    ingest(session_factory)
    with session_factory() as s:
        b5 = by_id(s, "SYNTH-BB-5")
        assert b5.time_precision == "month"
        assert (b5.city, b5.region) == ("Columbus", "Ohio")
