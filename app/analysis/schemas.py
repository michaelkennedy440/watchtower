from pydantic import BaseModel


class RequirementOut(BaseModel):
    time_precision: str
    geo_precision: str
    tz_known: bool


class ExplainerReadiness(BaseModel):
    name: str
    description: str
    requires: RequirementOut
    provider_configured: bool
    eligible: int
    ineligible: int
    ineligible_reasons: dict[str, int]
    can_run: bool  # eligible > 0 and a provider is configured


class Readiness(BaseModel):
    total: int
    explainers: list[ExplainerReadiness]
    note: str


class FindingOut(BaseModel):
    explainer: str
    status: str
    summary: str
    evidence: list[dict]
    limitations: list[str]
    data_provenance: str | None


class ExplainOut(BaseModel):
    sighting_id: int
    observed_display: str
    findings: list[FindingOut]
    note: str


class MonthRow(BaseModel):
    month: int
    name: str
    observed: int
    expected: float
    ratio: float
    ratio_ci95: list[float]  # year-block bootstrap; prefer this over p_value for display


class Seasonality(BaseModel):
    status: str
    total: int
    min_records: int | None = None
    years_used: int | None = None
    months: list[MonthRow] = []
    chi2: float | None = None
    df: int | None = None
    p_value: float | None = None
    effect_size: float | None = None
    caveats: list[str]
    attribution: list[str]


class PerCapitaRow(BaseModel):
    code: str
    name: str
    count: int
    person_years: int
    rate_per_100k_person_years: float
    relative_to_national: float
    ci95: list[float] | None


class PerCapita(BaseModel):
    status: str
    years: list[int]
    national_rate_per_100k_person_years: float | None = None
    min_count_for_ci: int | None = None
    items: list[PerCapitaRow] = []
    caveats: list[str]
    attribution: list[str]
