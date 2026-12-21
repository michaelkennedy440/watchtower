from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_db
from app.documents import search_pages
from app.models import Document, DocumentPage, Source

router = APIRouter(prefix="/documents", tags=["documents"])


class DocumentHit(BaseModel):
    document_id: int
    page: int
    title: str
    agency: str | None
    source_url: str | None
    source_name: str
    attribution: str | None
    snippet: str  # matched words are wrapped in [ ]


class DocumentSearch(BaseModel):
    query: str
    total_documents: int  # documents in the store (0 until a rights-verified source is loaded)
    hits: list[DocumentHit]


@router.get("/search", response_model=DocumentSearch)
def search(
    q: str = Query(..., min_length=2, max_length=200), limit: int = Query(10, ge=1, le=50), agency: str | None = None,
    include_synthetic: bool = False, db: Session = Depends(get_db),
):
    """Full-text search over document pages. Each hit names its document, page and source so it can be checked."""
    total = db.scalar(
        select(func.count(Document.id)).join(Source, Source.id == Document.source_id).where(include_synthetic or Source.is_synthetic.is_(False))
    ) or 0
    hits = search_pages(db, q, limit=limit, agency=agency, include_synthetic=include_synthetic)
    return DocumentSearch(query=q, total_documents=total, hits=[DocumentHit(**h.__dict__) for h in hits])


class PageOut(BaseModel):
    document_id: int
    title: str
    page: int
    page_count: int
    text: str
    source_url: str | None
    attribution: str | None


@router.get("/{document_id}/pages/{page}", response_model=PageOut)
def page(document_id: int, page: int, db: Session = Depends(get_db)):
    row = db.execute(
        select(Document, DocumentPage, Source).join(DocumentPage, DocumentPage.document_id == Document.id)
        .join(Source, Source.id == Document.source_id).where(Document.id == document_id, DocumentPage.page == page)
    ).first()
    if not row:
        raise HTTPException(404, "document page not found")
    d, p, s = row
    return PageOut(document_id=d.id, title=d.title, page=p.page, page_count=d.page_count, text=p.text, source_url=d.source_url, attribution=s.attribution)
