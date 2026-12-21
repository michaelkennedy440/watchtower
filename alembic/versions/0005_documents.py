"""documents store with full-text search

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-21
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "document",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("source_id", sa.Integer(), sa.ForeignKey("source.id"), nullable=False),
        sa.Column("external_id", sa.String(200), nullable=False),
        sa.Column("title", sa.String(500), nullable=False),
        sa.Column("agency", sa.String(100)),
        sa.Column("doc_type", sa.String(30)),
        sa.Column("released_on", sa.Date()),
        sa.Column("source_url", sa.String(1000)),
        sa.Column("page_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("content_hash", sa.String(64), nullable=False),
        sa.UniqueConstraint("source_id", "external_id"),
    )
    op.create_index("ix_document_source_id", "document", ["source_id"])
    op.create_table(
        "document_page",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("document_id", sa.Integer(), sa.ForeignKey("document.id"), nullable=False),
        sa.Column("page", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.UniqueConstraint("document_id", "page"),
    )
    op.create_index("ix_document_page_document_id", "document_page", ["document_id"])
    # SQLite FTS5 index over page text, kept in sync by triggers. Postgres would use a tsvector column instead.
    op.execute("CREATE VIRTUAL TABLE document_page_fts USING fts5(text, content='document_page', content_rowid='id', tokenize='porter unicode61')")
    op.execute("CREATE TRIGGER document_page_ai AFTER INSERT ON document_page BEGIN INSERT INTO document_page_fts(rowid, text) VALUES (new.id, new.text); END")
    op.execute("CREATE TRIGGER document_page_ad AFTER DELETE ON document_page BEGIN INSERT INTO document_page_fts(document_page_fts, rowid, text) VALUES ('delete', old.id, old.text); END")
    op.execute("CREATE TRIGGER document_page_au AFTER UPDATE ON document_page BEGIN INSERT INTO document_page_fts(document_page_fts, rowid, text) VALUES ('delete', old.id, old.text); INSERT INTO document_page_fts(rowid, text) VALUES (new.id, new.text); END")


def downgrade() -> None:
    for t in ("document_page_ai", "document_page_ad", "document_page_au"):
        op.execute(f"DROP TRIGGER IF EXISTS {t}")
    op.execute("DROP TABLE IF EXISTS document_page_fts")
    op.drop_index("ix_document_page_document_id", "document_page")
    op.drop_table("document_page")
    op.drop_index("ix_document_source_id", "document")
    op.drop_table("document")
