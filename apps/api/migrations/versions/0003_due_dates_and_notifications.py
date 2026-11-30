"""Due dates and notification dismissals

- action_items.due_source: where a task's due date came from ("document", "suggested", "manual").
  The existing due_date column was never filled in before, so no data needs moving.
- notification_dismissals: notifications the user has closed.

Each change is made only if it is missing, so this is safe to run more than once.

IMPORTANT: the app's startup create_all can NOT add a column to an existing table. Run
`python -m alembic upgrade head` before starting a version of the app that reads due_source.

Revision ID: 0003
Revises: 0002
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003"
down_revision: Union[str, None] = "0002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())

    columns = {column["name"] for column in inspector.get_columns("action_items")}
    if "due_source" not in columns:
        op.add_column("action_items", sa.Column("due_source", sa.String(), nullable=True))

    if "notification_dismissals" not in inspector.get_table_names():
        op.create_table(
            "notification_dismissals",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("key", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.UniqueConstraint("user_id", "key", name="uq_notification_dismissals_user_key"),
        )
        op.create_index("ix_notification_dismissals_user_id", "notification_dismissals", ["user_id"])


def downgrade() -> None:
    # Dropping these would delete users' dismissals and task date sources.
    raise RuntimeError("This migration cannot be undone: it would delete user data.")
