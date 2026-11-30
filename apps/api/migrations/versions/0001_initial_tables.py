"""Initial tables

Creates the three tables the app uses. Each one is created only if it is missing, so this
migration is safe on a database where the app already created the tables on startup.

Revision ID: 0001
Revises:
Create Date: 2026-11-29
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    existing = set(sa.inspect(op.get_bind()).get_table_names())

    if "estate_documents" not in existing:
        op.create_table(
            "estate_documents",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("file_name", sa.String(), nullable=False),
            sa.Column("file_type", sa.String(), nullable=False),
            sa.Column("file_url", sa.String(), nullable=True),
            sa.Column("file_size_bytes", sa.Integer(), nullable=True),
            sa.Column("uploaded_at", sa.DateTime(), nullable=True),
            sa.Column("processed", sa.Boolean(), nullable=True),
            sa.Column("extracted_data", sa.JSON(), nullable=True),
            sa.Column("raw_text", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_estate_documents_user_id", "estate_documents", ["user_id"])

    if "action_items" not in existing:
        op.create_table(
            "action_items",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("document_id", sa.Uuid(), sa.ForeignKey("estate_documents.id"), nullable=True),
            sa.Column("title", sa.String(), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("category", sa.String(), nullable=False),
            sa.Column("priority", sa.String(), nullable=False),
            sa.Column("timeline", sa.String(), nullable=False),
            sa.Column("completed", sa.Boolean(), nullable=True),
            sa.Column("due_date", sa.DateTime(), nullable=True),
            sa.Column("legal_context", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
            sa.Column("updated_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_action_items_user_id", "action_items", ["user_id"])

    if "memory_items" not in existing:
        op.create_table(
            "memory_items",
            sa.Column("id", sa.Uuid(), primary_key=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("memory_type", sa.String(), nullable=False),
            sa.Column("file_url", sa.String(), nullable=True),
            sa.Column("content", sa.Text(), nullable=True),
            sa.Column("caption", sa.String(), nullable=True),
            sa.Column("tags", sa.JSON(), nullable=True),
            sa.Column("uploaded_at", sa.DateTime(), nullable=True),
            sa.Column("processed", sa.Boolean(), nullable=True),
            sa.Column("embedding", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_memory_items_user_id", "memory_items", ["user_id"])


def downgrade() -> None:
    # Dropping these tables deletes all user data, so the initial migration is not reversible.
    raise RuntimeError("The initial migration cannot be undone: it would delete all user data.")
