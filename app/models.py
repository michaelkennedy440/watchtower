from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base


class Source(Base):
    __tablename__ = "source"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100), unique=True)
    url: Mapped[str | None] = mapped_column(String(500))
    license: Mapped[str | None] = mapped_column(String(200))
    # verified | unverified | synthetic  (real data is only ingested when "verified")
    license_status: Mapped[str] = mapped_column(String(20))
    is_synthetic: Mapped[bool] = mapped_column(Boolean, default=False)
    attribution: Mapped[str | None] = mapped_column(String(500))


class IngestRun(Base):
    __tablename__ = "ingest_run"
    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("source.id"))
    started_at: Mapped[datetime] = mapped_column(DateTime)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime)
    status: Mapped[str] = mapped_column(String(20), default="running")
    n_read: Mapped[int] = mapped_column(Integer, default=0)
    n_inserted: Mapped[int] = mapped_column(Integer, default=0)
    n_duplicate: Mapped[int] = mapped_column(Integer, default=0)
    n_rejected: Mapped[int] = mapped_column(Integer, default=0)
    n_linked: Mapped[int] = mapped_column(Integer, default=0)
    n_excluded: Mapped[int] = mapped_column(Integer, default=0)  # skipped for unclear usage rights
    exclusion_note: Mapped[str | None] = mapped_column(Text)
    source: Mapped[Source] = relationship()


class RawRecord(Base):
    """Original record exactly as received. Never modified after insert."""

    __tablename__ = "raw_record"
    __table_args__ = (UniqueConstraint("source_id", "content_hash"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("source.id"))
    run_id: Mapped[int] = mapped_column(ForeignKey("ingest_run.id"))
    source_record_id: Mapped[str | None] = mapped_column(String(200))
    raw_json: Mapped[str] = mapped_column(Text)
    content_hash: Mapped[str] = mapped_column(String(64))


class Rejection(Base):
    __tablename__ = "ingest_rejection"
    id: Mapped[int] = mapped_column(primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("ingest_run.id"))
    raw_record_id: Mapped[int | None] = mapped_column(ForeignKey("raw_record.id"))
    source_record_id: Mapped[str | None] = mapped_column(String(200))
    reason: Mapped[str] = mapped_column(String(300))


class Sighting(Base):
    __tablename__ = "sighting"
    id: Mapped[int] = mapped_column(primary_key=True)
    raw_record_id: Mapped[int] = mapped_column(ForeignKey("raw_record.id"), unique=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("source.id"), index=True)
    # UTC if tz_known, otherwise local wall-clock time as reported.
    observed_at: Mapped[datetime] = mapped_column(DateTime, index=True)
    tz_known: Mapped[bool] = mapped_column(Boolean, default=False)
    time_precision: Mapped[str] = mapped_column(String(10))  # month | day | minute
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    geo_precision: Mapped[str | None] = mapped_column(String(10))  # point | city | region | unspecified | country
    city: Mapped[str | None] = mapped_column(String(200))
    region: Mapped[str | None] = mapped_column(String(100))
    country: Mapped[str | None] = mapped_column(String(100), index=True)
    state_code: Mapped[str | None] = mapped_column(String(2), index=True)  # US only; null if unresolved/ambiguous
    shape_raw: Mapped[str | None] = mapped_column(String(100))
    shape: Mapped[str] = mapped_column(String(30), index=True)
    duration_seconds: Mapped[float | None] = mapped_column(Float)
    duration_raw: Mapped[str | None] = mapped_column(String(100))
    description: Mapped[str | None] = mapped_column(Text)
    fingerprint: Mapped[str] = mapped_column(String(40), index=True)
    # Cross-source probable duplicate; points at the earliest matching sighting.
    duplicate_of_id: Mapped[int | None] = mapped_column(ForeignKey("sighting.id"), index=True)
    source_url: Mapped[str | None] = mapped_column(String(1000))
    verification_status: Mapped[str | None] = mapped_column(String(40))
    origin: Mapped[str | None] = mapped_column(String(60), index=True)  # upstream archive
    quality_flags: Mapped[str] = mapped_column(Text, default="")  # comma-separated

    source: Mapped[Source] = relationship()
    raw_record: Mapped[RawRecord] = relationship()

    @property
    def source_record_id(self) -> str | None:
        return self.raw_record.source_record_id
