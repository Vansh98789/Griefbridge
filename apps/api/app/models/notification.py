from sqlalchemy import Column, DateTime, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base
from datetime import datetime
import uuid


class NotificationDismissal(Base):
    """A notification the user has closed. Notifications themselves are worked out from the
    user's tasks and documents each time; only the dismissals are stored.

    The key includes what the notification is about (for a task: the task and its due date), so
    a notification comes back if the situation changes, for example when the date is moved.
    """

    __tablename__ = "notification_dismissals"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_notification_dismissals_user_key"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    key = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
