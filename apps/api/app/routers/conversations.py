"""
Conversations Router
--------------------
Lets a person choose to keep their Companion conversation so they can come back to it. It is off
until they turn it on, and everything saved can be deleted by them at any time.
"""
from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StrictBool, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.models.conversation import CompanionMessage
from app.services import conversation_service as conversations

router = APIRouter(prefix="/api/conversations", tags=["conversations"])


class EmotionalContextIn(BaseModel):
    detectedEmotion: Literal["grief", "anger", "overwhelmed", "calm", "hopeful", "neutral"]
    distressLevel: int = Field(ge=0, le=10)
    mode: Literal["support", "task", "memory"]


class MessageIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=conversations.MAX_CHARS)
    emotionalContext: Optional[EmotionalContextIn] = None

    @field_validator("content")
    @classmethod
    def _content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("A message can't be empty.")
        return value


class SaveRequest(BaseModel):
    messages: list[MessageIn] = Field(min_length=1, max_length=conversations.MAX_PER_REQUEST)


class SettingsIn(BaseModel):
    enabled: StrictBool


async def _count(db: AsyncSession, user_id: str) -> int:
    return (await db.execute(
        select(func.count()).select_from(CompanionMessage).where(CompanionMessage.user_id == user_id)
    )).scalar_one()


@router.get("")
async def get_conversation(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Whether saving is on, how many messages are saved, and (only when saving is on) the latest ones."""
    enabled = await conversations.is_enabled(db, user_id)
    return {
        "enabled": enabled,
        "savedCount": await _count(db, user_id),
        "messages": await conversations.recent_messages(db, user_id) if enabled else [],
    }


@router.put("/settings")
async def save_settings(
    body: SettingsIn,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Turn saving on or off. Turning it off stops saving; it does not delete what was saved."""
    await conversations.set_enabled(db, user_id, body.enabled)
    return {"enabled": body.enabled, "savedCount": await _count(db, user_id)}


@router.post("/messages")
async def save_messages(
    body: SaveRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Save the latest messages. Stores nothing, and says so, when saving is off."""
    messages = [
        {
            "role": m.role,
            "content": m.content,
            # What the Companion detected is kept for its own replies only.
            "emotional_context": m.emotionalContext.model_dump() if m.emotionalContext and m.role == "assistant" else None,
        }
        for m in body.messages
    ]
    return {"saved": await conversations.save_messages(db, user_id, messages)}


@router.delete("")
async def delete_conversation(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Delete every saved message. Safe to repeat."""
    return {"removed": await conversations.clear(db, user_id)}
