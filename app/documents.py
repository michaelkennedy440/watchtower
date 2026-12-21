"""Documents store: add documents (gated by source rights) and search their pages."""
import hashlib
import re
from dataclasses import dataclass
from datetime import date

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import Document, DocumentPage, Source


_EXTERNAL_ID = re.compile(r"^[A-Za-z0-9._-]{1,200}$")


class DocumentRefused(RuntimeError):
    pass


def add_document(
    session: Session, source: Source, external_id: str, title: str, pages: list[str], *, agency: str | None = None,
    doc_type: str | None = None, released_on: date | None = None, source_url: str | None = None, allow_synthetic: bool = False,
) -> Document | None:
    """Store one document with its pages. Returns None if this (source, external_id) already exists.

    Refuses real sources that are not license-verified, and synthetic sources outside tests, like the sighting runner.
    """
    if source.is_synthetic:
        if not allow_synthetic:
            raise DocumentRefused("synthetic documents may only be added in tests (allow_synthetic=True)")
    elif source.license_status != "verified":
        raise DocumentRefused(f"source {source.name!r} license_status={source.license_status!r}; see docs/DATA_SOURCES.md")
    if not _EXTERNAL_ID.match(external_id):
        raise DocumentRefused(f"external_id {external_id[:40]!r} must match [A-Za-z0-9._-]{{1,200}}")
    if session.query(Document).filter_by(source_id=source.id, external_id=external_id).first():
        return None
    body = "\n".join(pages)
    doc = Document(
        source_id=source.id, external_id=external_id, title=title, agency=agency, doc_type=doc_type, released_on=released_on,
        source_url=source_url, page_count=len(pages), content_hash=hashlib.sha256(body.encode()).hexdigest(),
    )
    session.add(doc)
    session.flush()
    session.add_all(DocumentPage(document_id=doc.id, page=i, text=t) for i, t in enumerate(pages, start=1))
    session.commit()
    return doc


@dataclass
class Hit:
    document_id: int
    page: int
    title: str
    agency: str | None
    source_url: str | None
    source_name: str
    attribution: str | None
    snippet: str


def fts_query(q: str) -> str | None:
    """Turn free text into a safe FTS5 query: each word quoted, joined by AND. Never passes user syntax through."""
    words = re.findall(r"[A-Za-z0-9]{2,}", q)[:12]
    return " AND ".join(f'"{w}"' for w in words) or None


def search_pages(session: Session, q: str, *, limit: int = 10, agency: str | None = None, include_synthetic: bool = False) -> list[Hit]:
    match = fts_query(q)
    if not match:
        return []
    sql = text(
        """
        SELECT d.id, p.page, d.title, d.agency, d.source_url, s.name, s.attribution,
               snippet(document_page_fts, 0, '[', ']', ' ... ', 24) AS snip
        FROM document_page_fts f
        JOIN document_page p ON p.id = f.rowid
        JOIN document d ON d.id = p.document_id
        JOIN source s ON s.id = d.source_id
        WHERE document_page_fts MATCH :m
          AND (:syn = 1 OR s.is_synthetic = 0)
          AND (:agency IS NULL OR d.agency = :agency)
        ORDER BY bm25(document_page_fts)
        LIMIT :lim
        """
    )
    rows = session.execute(sql, {"m": match, "syn": int(include_synthetic), "agency": agency, "lim": limit}).all()
    return [Hit(*r) for r in rows]
