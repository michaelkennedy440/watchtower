from datetime import datetime

import pytest

from app.ingest.base import Candidate
from app.ingest.normalize import RejectError, normalize, normalize_shape, parse_datetime, parse_duration

NOW = datetime(2026, 1, 1)


def test_date_formats_and_flags():
    dt, tz, prec, flags = parse_datetime("2001-05-03 21:30", NOW)
    assert (dt, tz, prec) == (datetime(2001, 5, 3, 21, 30), False, "minute") and "tz_unknown" in flags
    dt, tz, prec, flags = parse_datetime("2010-01-02T03:04:05+02:00", NOW)
    assert dt == datetime(2010, 1, 2, 1, 4, 5) and tz
    dt, _, prec, flags = parse_datetime("06/15/1999", NOW)
    assert dt == datetime(1999, 6, 15) and prec == "day" and "date_assumed_mdy" in flags


def test_two_digit_year_pivot():
    assert parse_datetime("10/10/06 20:00", NOW)[0].year == 2006
    assert parse_datetime("10/10/75 20:00", NOW)[0].year == 1975
    assert parse_datetime("10/10/30", NOW)[0].year == 1930  # future 2030 rolled back


@pytest.mark.parametrize("bad", [None, "", "garbage", "2999-01-01", "1700-01-01", "13/45/2000"])
def test_bad_dates_rejected(bad):
    with pytest.raises(RejectError):
        parse_datetime(bad, NOW)


@pytest.mark.parametrize("raw,secs", [
    ("5 minutes", 300), ("~2 hrs", 7200), ("30 sec", 30), ("1 hour 30 min", 5400),
    ("10-15 minutes", 750), ("300", 300),
])
def test_durations(raw, secs):
    assert parse_duration(raw)[1] == secs


@pytest.mark.parametrize("raw", ["a while", "5 parsecs", "-3 min", "9999 days"])
def test_unparseable_durations_are_null_not_guessed(raw):
    _, secs, flags = parse_duration(raw)
    assert secs is None and "duration_unparsed" in flags


def test_shapes():
    assert normalize_shape("Disc")[1] == "disk"
    assert normalize_shape("")[1] == "unknown"
    assert normalize_shape("weird blob") == ("weird blob", "other", ["shape_unmapped"])


def test_bad_coords_nulled_with_flag():
    n = normalize(Candidate(occurred="2001-01-01", latitude="999", longitude="10", city="x"), NOW)
    assert n.latitude is None and "coords_out_of_range" in n.flags and n.geo_precision is None
    n = normalize(Candidate(occurred="2001-01-01", latitude=0, longitude=0), NOW)
    assert n.latitude is None and "coords_null_island" in n.flags


def test_location_cleanup():
    n = normalize(Candidate(occurred="2001-01-01", city=" springfield ", region="il", country="usa"), NOW)
    assert (n.city, n.region, n.country) == ("Springfield", "IL", "US")
