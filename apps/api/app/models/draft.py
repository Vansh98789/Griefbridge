from sqlalchemy import JSON, Column, DateTime, ForeignKey, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base
from datetime import datetime
import uuid


class TaskDraft(Base):
    """A saved letter or email for one task. At most one per task and user.

    The text can be edited by the user, so what is stored here is the user's current version.
    """

    __tablename__ = "task_drafts"
    __table_args__ = (UniqueConstraint("user_id", "task_id", name="uq_task_drafts_user_task"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    task_id = Column(
        UUID(as_uuid=True), ForeignKey("action_items.id", ondelete="CASCADE"), nullable=False
    )
    subject = Column(String, nullable=False, default="")
    body = Column(Text, nullable=False, default="")
    # Where each fact in the letter came from: [{"fact": "...", "from": "..."}]
    sources = Column(JSON, nullable=True)
    # The document the facts were taken from, if any (not a foreign key: the draft stays
    # readable even if that document is later deleted).
    source_document_id = Column(UUID(as_uuid=True), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
