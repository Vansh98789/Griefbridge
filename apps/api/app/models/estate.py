from sqlalchemy import Column, String, Boolean, DateTime, JSON, Float, ForeignKey, Integer, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.core.database import Base
from datetime import datetime
import uuid


class EstateDocument(Base):
    __tablename__ = "estate_documents"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    file_name = Column(String, nullable=False)
    file_type = Column(String, nullable=False, default="other")
    file_url = Column(String, nullable=True)
    file_size_bytes = Column(Integer, nullable=True)
    uploaded_at = Column(DateTime, default=datetime.utcnow)
    processed = Column(Boolean, default=False)
    extracted_data = Column(JSON, nullable=True)
    raw_text = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class ActionItem(Base):
    __tablename__ = "action_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(String, nullable=False, index=True)
    document_id = Column(UUID(as_uuid=True), ForeignKey("estate_documents.id"), nullable=True)
    title = Column(String, nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String, nullable=False)
    priority = Column(String, nullable=False, default="medium")
    timeline = Column(String, nullable=False, default="month1")
    completed = Column(Boolean, default=False)
    due_date = Column(DateTime, nullable=True)  # a calendar date, stored at midnight
    # Where the date came from: "document" (stated in an uploaded document), "suggested"
    # (worked out from the date of passing), "manual" (set by the user), or NULL (no date).
    due_source = Column(String, nullable=True)
    legal_context = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
