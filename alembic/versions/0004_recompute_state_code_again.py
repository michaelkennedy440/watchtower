"""recompute state_code (ambiguous text no longer falls back to a second field)

Revision ID: 0004
Revises: 0003
"""
from typing import Sequence, Union

from alembic import op

revision: str = "0004"
down_revision: Union[str, Sequence[str], None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    import sqlalchemy as sa
    from app.geo import resolve_us_state

    bind = op.get_bind()
    for rid, region, city, old in bind.execute(sa.text("SELECT id, region, city, state_code FROM sighting WHERE country = 'US'")).all():
        new = resolve_us_state(region, city)
        if new != old:
            bind.execute(sa.text("UPDATE sighting SET state_code = :c WHERE id = :i"), {"c": new, "i": rid})


def downgrade() -> None:
    pass
