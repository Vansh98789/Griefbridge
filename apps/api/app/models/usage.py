from sqlalchemy import Column, DateTime, Index, String
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base
from datetime import datetime
import uuid


class UsageEvent(Base):
    """One use of something that costs money or free-tier quota (an AI call).

    Limits are worked out by counting these within a window, so they hold across restarts and
    across the web app and the API. Old rows are removed as new ones are written.
    """

    __tablename__ = "usage_events"
    __table_args__ = (Index("ix_usage_events_user_kind_time", "user_id", "kind", "created_at"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False)
    kind = Column(String, nullable=False)
    created_at = Column(DateTime, nullable=False, default=datetime.utcnow)
