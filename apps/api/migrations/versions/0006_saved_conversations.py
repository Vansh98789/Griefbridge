"""Saved conversations
Adds the table for saved Companion messages and the table for a person's own choices about their
data (saving conversations is off by default). Each table is created only if it is missing.

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0006"
down_revision: Union[str, None] = "0005"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    existing = sa.inspect(op.get_bind()).get_table_names()

    if "companion_messages" not in existing:
        op.create_table(
            "companion_messages",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("role", sa.String(), nullable=False),
            sa.Column("content", sa.Text(), nullable=False),
            sa.Column("emotional_context", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=False),
        )
        op.create_index("ix_companion_messages_user_id", "companion_messages", ["user_id"])
        op.create_index("ix_companion_messages_user_time", "companion_messages", ["user_id", "created_at"])

    if "user_preferences" not in existing:
        op.create_table(
            "user_preferences",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("save_conversations", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_user_preferences_user_id", "user_preferences", ["user_id"], unique=True)


def downgrade() -> None:
    # Dropping the tables would delete people's saved conversations and choices.
    raise RuntimeError("This migration cannot be undone: it would delete saved conversations.")
