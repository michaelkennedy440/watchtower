import calendar
from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, computed_field


class SourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    url: str | None
    license: str | None
    license_status: str
    is_synthetic: bool
    attribution: str | None


class SightingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    source_id: int
    source_record_id: str | None  # the source archive's own identifier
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
    shape: str
    shape_raw: str | None
    duration_seconds: float | None
    duration_raw: str | None
    description: str | None
    duplicate_of_id: int | None
    source_url: str | None
    verification_status: str | None
    origin: str | None
    quality_flags: str

    @computed_field
    @property
    def observed_display(self) -> str:
        """Date text at the precision actually known: '1960-05' | '1960-05-03' | '1960-05-03T21:30 local|UTC'."""
        d = self.observed_at
        if self.time_precision == "month":
            return d.strftime("%Y-%m")
        if self.time_precision == "day":
            return d.strftime("%Y-%m-%d")
        return d.strftime("%Y-%m-%dT%H:%M") + (" UTC" if self.tz_known else " local")

    @computed_field
    @property
    def observed_period_end(self) -> date:
        """Last day the event could have occurred (== observed date unless precision is month)."""
        d = self.observed_at
        if self.time_precision == "month":
            return d.date().replace(day=calendar.monthrange(d.year, d.month)[1])
        return d.date()

    @computed_field
    @property
    def time_of_day_known(self) -> bool:
        return self.time_precision == "minute"

    @computed_field
    @property
    def location_is_approximate(self) -> bool:
        """True unless coordinates are a point as reported. Do not map or cluster approximate locations as event sites."""
        return self.geo_precision != "point"


class SightingDetail(SightingOut):
    source: SourceOut
    raw_record: dict
    ingest_run_id: int


class SightingPage(BaseModel):
    attribution: list[str]
    total: int
    limit: int
    offset: int
    items: list[SightingOut]


class RegionRow(BaseModel):
    code: str
    name: str
    count: int
    share: float
    earliest: datetime
    latest: datetime
    # Mean of the records' approximate coordinates. A label anchor for the state, not an event location.
    mean_latitude: float | None
    mean_longitude: float | None


class RegionStats(BaseModel):
    country: str
    total: int
    resolved: int
    unresolved: int
    items: list[RegionRow]
    attribution: list[str]
    note: str


class MonthStateRow(BaseModel):
    period: str  # YYYY-MM of the indexed date (month-level for most records)
    code: str  # USPS state code
    count: int


class CountRow(BaseModel):
    key: str | None
    count: int


class IngestRunOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    source_id: int
    started_at: datetime
    finished_at: datetime | None
    status: str
    n_read: int
    n_inserted: int
    n_duplicate: int
    n_rejected: int
    n_linked: int
    n_excluded: int
    exclusion_note: str | None


class Summary(BaseModel):
    total: int
    earliest: datetime | None
    latest: datetime | None
    with_coordinates: int
    by_time_precision: dict[str, int]
    by_geo_precision: dict[str, int]
    attribution: list[str]
    note: str


class MetaSource(SourceOut):
    record_count: int
    origins: dict[str, int]


class FieldCompleteness(BaseModel):
    coordinates: float
    state_code: float
    description: float
    shape_known: float
    duration: float
    source_url: float
    time_of_day: float


class Coverage(BaseModel):
    records: int
    earliest: datetime | None
    latest: datetime | None
    by_time_precision: dict[str, int]
    by_geo_precision: dict[str, int]
    countries: dict[str, int]
    us_states_covered: int
    field_completeness: FieldCompleteness


class LastIngest(BaseModel):
    id: int
    finished_at: datetime | None
    status: str


class Meta(BaseModel):
    api_version: str
    sources: list[MetaSource]
    coverage: Coverage
    enums: dict[str, dict[str, str]]
    caveats: list[str]
    last_ingest: LastIngest | None
