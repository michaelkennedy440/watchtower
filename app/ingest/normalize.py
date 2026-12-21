import re

from app.geo import resolve_us_state
from dataclasses import dataclass, field
from datetime import datetime, timezone

from app.ingest.base import Candidate


class RejectError(ValueError):
    pass


@dataclass
class Normalized:
    observed_at: datetime
    tz_known: bool
    time_precision: str
    latitude: float | None
    longitude: float | None
    geo_precision: str | None
    city: str | None
    region: str | None
    country: str | None
    state_code: str | None
    shape_raw: str | None
    shape: str
    duration_seconds: float | None
    duration_raw: str | None
    description: str | None
    flags: list[str] = field(default_factory=list)


def _clean(s) -> str | None:
    if s is None:
        return None
    s = re.sub(r"\s+", " ", str(s)).strip()
    return s or None


_FORMATS = [
    "%m/%d/%Y %H:%M:%S", "%m/%d/%Y %H:%M", "%m/%d/%Y",
    "%m/%d/%y %H:%M", "%m/%d/%y",
    "%B %d, %Y %H:%M", "%B %d, %Y",
]


def parse_datetime(value, now: datetime | None = None) -> tuple[datetime, bool, str, list[str]]:
    now = now or datetime.now(timezone.utc).replace(tzinfo=None)
    s = _clean(value)
    if not s:
        raise RejectError("missing date")
    flags: list[str] = []
    has_time = bool(re.search(r"\d:\d\d", s))
    dt, tz_known = None, False
    if re.match(r"^\d{4}-\d{2}-\d{2}", s):
        try:
            dt = datetime.fromisoformat(s)
        except ValueError:
            raise RejectError(f"unparseable date: {s!r}")
        if dt.tzinfo is not None:
            dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
            tz_known = True
    else:
        for fmt in _FORMATS:
            try:
                dt = datetime.strptime(s, fmt)
            except ValueError:
                continue
            flags.append("date_assumed_mdy")
            if "%y" in fmt:
                flags.append("two_digit_year")
                if dt.year > now.year:
                    dt = dt.replace(year=dt.year - 100)
            break
    if dt is None:
        raise RejectError(f"unparseable date: {s!r}")
    if dt.year < 1800:
        raise RejectError(f"date before 1800: {s!r}")
    if dt > now:
        raise RejectError(f"date in the future: {s!r}")
    if has_time and dt.hour == dt.minute == dt.second == 0:
        has_time, tz_known = False, False  # midnight = date-only source, time of day unknown
        flags.append("time_unknown")
    if not tz_known:
        flags.append("tz_unknown")
    return dt, tz_known, "minute" if has_time else "day", flags


SHAPES = {
    "light": "light", "lights": "light", "flash": "flash", "fireball": "fireball", "formation": "formation",
    "triangle": "triangle", "triangular": "triangle", "delta": "triangle",
    "circle": "circle", "round": "circle",
    "disk": "disk", "disc": "disk", "saucer": "disk",
    "sphere": "sphere", "orb": "sphere", "ball": "sphere",
    "oval": "oval", "elliptical": "oval", "egg": "egg", "teardrop": "teardrop",
    "cigar": "cigar", "cylinder": "cylinder", "cylindrical": "cylinder",
    "rectangle": "rectangle", "diamond": "diamond",
    "chevron": "chevron", "boomerang": "chevron", "cross": "cross",
    "changing": "changing", "other": "other",
}


def normalize_shape(value) -> tuple[str | None, str, list[str]]:
    raw = _clean(value)
    if not raw or raw.lower() in {"unknown", "n/a", "none"}:
        return raw, "unknown", []
    shape = SHAPES.get(raw.lower())
    if shape is None:
        return raw, "other", ["shape_unmapped"]
    return raw, shape, []


_UNITS = {
    "s": 1, "sec": 1, "secs": 1, "second": 1, "seconds": 1,
    "m": 60, "min": 60, "mins": 60, "minute": 60, "minutes": 60,
    "h": 3600, "hr": 3600, "hrs": 3600, "hour": 3600, "hours": 3600,
}
_NUM = r"(\d+(?:\.\d+)?)"
_MAX_SECONDS = 30 * 86400


def parse_duration(value) -> tuple[str | None, float | None, list[str]]:
    raw = _clean(value)
    if not raw:
        return None, None, []
    s = re.sub(r"~|approx(?:imately)?\.?|about|around", "", raw.lower()).strip()
    flags: list[str] = []
    secs: float | None = None
    if re.fullmatch(_NUM, s):
        secs = float(s)
        flags.append("duration_unit_assumed_seconds")
    else:
        m = re.fullmatch(rf"{_NUM}\s*(?:-|to)\s*{_NUM}\s*([a-z]+)", s)
        if m and m.group(3) in _UNITS:
            secs = (float(m.group(1)) + float(m.group(2))) / 2 * _UNITS[m.group(3)]
            flags.append("duration_range_midpoint")
        else:
            parts = re.findall(rf"{_NUM}\s*([a-z]+)", s)
            if parts and all(u in _UNITS for _, u in parts) and re.fullmatch(
                rf"(?:\s*(?:and|,)?\s*{_NUM}\s*[a-z]+)+\s*", s
            ):
                secs = sum(float(n) * _UNITS[u] for n, u in parts)
    if secs is None or secs <= 0 or secs > _MAX_SECONDS:
        return raw, None, ["duration_unparsed"]
    return raw, secs, flags


_COUNTRIES = {
    "us": "US", "usa": "US", "united states": "US", "united states of america": "US",
    "ca": "CA", "canada": "CA", "gb": "GB", "uk": "GB", "united kingdom": "GB",
    "au": "AU", "australia": "AU",
}


def normalize_location(c: Candidate):
    flags: list[str] = []
    city = _clean(c.city)
    city = city.title() if city else None
    region = _clean(c.region)
    if region:
        region = region.upper() if len(region) <= 3 else region.title()
    country = _clean(c.country)
    if country:
        country = _COUNTRIES.get(country.lower(), country.upper() if len(country) == 2 else country.title())
    lat = lon = None
    if c.latitude not in (None, "") or c.longitude not in (None, ""):
        try:
            la, lo = float(c.latitude), float(c.longitude)
        except (TypeError, ValueError):
            la = lo = None
            flags.append("coords_unparsed")
        if la is not None:
            if not (-90 <= la <= 90 and -180 <= lo <= 180):
                flags.append("coords_out_of_range")
            elif la == 0 and lo == 0:
                flags.append("coords_null_island")
            else:
                lat, lon = la, lo
    geo = "point" if lat is not None else None  # geo_precision describes coordinates only
    return city, region, country, lat, lon, geo, flags


def normalize(c: Candidate, now: datetime | None = None) -> Normalized:
    observed_at, tz_known, precision, flags = parse_datetime(c.occurred, now)
    if c.time_precision:
        precision = c.time_precision
        if precision == "month":
            flags.append("date_month_precision")
    flags += c.flags
    city, region, country, lat, lon, geo, f = normalize_location(c)
    flags += f
    if c.geo_precision and lat is not None:
        geo = c.geo_precision
    shape_raw, shape, f = normalize_shape(c.shape)
    flags += f
    duration_raw, secs, f = parse_duration(c.duration)
    flags += f
    state = resolve_us_state(region, city) if country == "US" else None
    return Normalized(
        observed_at, tz_known, precision, lat, lon, geo, city, region, country, state,
        shape_raw, shape, secs, duration_raw, _clean(c.description), flags,
    )
