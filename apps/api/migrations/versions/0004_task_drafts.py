"""Task drafts

Adds the table that stores a letter or email draft for a task. Created only if it is missing.

Revision ID: 0004
Revises: 0003
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0004"
down_revision: Union[str, None] = "0003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    if "task_drafts" in sa.inspect(op.get_bind()).get_table_names():
        return
    op.create_table(
        "task_drafts",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.String(), nullable=False),
        sa.Column(
            "task_id", sa.Uuid(), sa.ForeignKey("action_items.id", ondelete="CASCADE"), nullable=False
        ),
        sa.Column("subject", sa.String(), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("sources", sa.JSON(), nullable=True),
        sa.Column("source_document_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
        sa.Column("updated_at", sa.DateTime(), nullable=True),
        sa.UniqueConstraint("user_id", "task_id", name="uq_task_drafts_user_task"),
    )
    op.create_index("ix_task_drafts_user_id", "task_drafts", ["user_id"])


def downgrade() -> None:
    # Dropping the table would delete users' saved drafts.
    raise RuntimeError("This migration cannot be undone: it would delete users' saved drafts.")
