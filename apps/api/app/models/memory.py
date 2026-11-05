from sqlalchemy import Column, String, Boolean, DateTime, JSON, Text, ARRAY, Float
from sqlalchemy.dialects.postgresql import UUID
from app.core.database import Base
from datetime import datetime
import uuid


class MemoryItem(Base):
    __tablename__ = "memory_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    memory_type = Column(String, nullable=False)  # photo, voice_memo, video, text
    file_url = Column(String, nullable=True)
    content = Column(Text, nullable=True)  # for text memories or transcriptions
    caption = Column(String, nullable=True)
    tags = Column(JSON, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    processed = Column(Boolean, default=False)
    embedding = Column(JSON, nullable=True)  # vector as JSON array for compatibility
    created_at = Column(DateTime, default=datetime.utcnow)
