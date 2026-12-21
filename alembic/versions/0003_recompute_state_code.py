"""recompute state_code with the stricter resolver

Revision ID: 0003
Revises: 0002
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: Union[str, Sequence[str], None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """state_code is derived from region/city; recompute it. Raw records and original fields are untouched."""
    from app.geo import resolve_us_state

    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, region, city, state_code FROM sighting WHERE country = 'US'")).all()
    for rid, region, city, old in rows:
        new = resolve_us_state(region, city)
        if new != old:
            bind.execute(sa.text("UPDATE sighting SET state_code = :c WHERE id = :i"), {"c": new, "i": rid})


def downgrade() -> None:
    pass  # derived data; nothing to undo
