"""Usage events

Adds the table that records each use of an AI service, so a fair-use limit can be applied per
person. Created only if it is missing.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0005"
down_revision: Union[str, None] = "0004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    if "usage_events" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "usage_events",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column("kind", sa.String(), nullable=False),
        sa.Column("created_at", sa.DateTime(), nullable=False),
    )
    op.create_index("ix_usage_events_user_kind_time", "usage_events", ["user_id", "kind", "created_at"])


def downgrade() -> None:
    # The records are only bookkeeping, but undoing this would reset everyone's limits.
    raise RuntimeError("This migration cannot be undone: it would reset everyone's usage limits.")
