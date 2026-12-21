from dataclasses import dataclass

TIME_RANK = {"month": 0, "day": 1, "minute": 2}
# Ordered by how closely coordinates pin down the event site.
GEO_RANK = {None: 0, "country": 1, "unspecified": 2, "region": 3, "city": 4, "point": 5}


@dataclass(frozen=True)
class Requirement:
    """Minimum data quality an analysis needs before its output means anything."""

    time_precision: str = "minute"
    geo_precision: str = "point"
    tz_known: bool = False

    def reasons_unmet(self, time_precision: str, geo_precision: str | None, tz_known: bool) -> list[str]:
        out = []
        if TIME_RANK[time_precision] < TIME_RANK[self.time_precision]:
            out.append(f"time precision is {time_precision!r}, needs {self.time_precision!r}")
        if GEO_RANK.get(geo_precision, 0) < GEO_RANK[self.geo_precision]:
            have = "no usable coordinates" if geo_precision is None else f"location precision is {geo_precision!r}"
            out.append(f"{have}, needs {self.geo_precision!r}")
        if self.tz_known and not tz_known:
            out.append("timezone unknown (needs UTC time)")
        return out
