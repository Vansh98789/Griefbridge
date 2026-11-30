"""
Conversation service
--------------------
Optional saving of the Companion conversation, so someone can come back to it later.

Saving is OFF until the person turns it on, and the server enforces that: a request to save
while it is off stores nothing. Saved messages belong to one person, are included in their export,
and are removed with everything else. Only the most recent messages are kept, so the table
cannot grow without limit.
"""
from datetime import datetime, timedelta
from typing import Any, Optional

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.conversation import CompanionMessage, UserPreference

# How many saved messages are kept per person; older ones are removed as new ones arrive.
MAX_KEPT = 500
# How many are brought back when the conversation is opened.
RESTORE_COUNT = 50
# The page sends the latest exchange after each reply: one message from the person, one reply.
MAX_PER_REQUEST = 4
MAX_CHARS = 4000


def _now() -> datetime:
    return datetime.utcnow()


async def is_enabled(db: AsyncSession, user_id: str) -> bool:
    value = (await db.execute(
        select(UserPreference.save_conversations).where(UserPreference.user_id == user_id)
    )).scalar_one_or_none()
    return bool(value)


async def set_enabled(db: AsyncSession, user_id: str, enabled: bool) -> None:
    """Turns saving on or off. Turning it off stops saving; it does not delete what was saved."""
    preference = (await db.execute(
        select(UserPreference).where(UserPreference.user_id == user_id)
    )).scalar_one_or_none()
    if preference is None:
        preference = UserPreference(user_id=user_id)
        db.add(preference)
    preference.save_conversations = enabled
    await db.commit()


async def save_messages(
    db: AsyncSession, user_id: str, messages: list[dict[str, Any]], now: Optional[datetime] = None
) -> int:
    """Saves messages if the person has turned saving on. Returns how many were saved."""
    if not messages or not await is_enabled(db, user_id):
        return 0
    base = now or _now()
    for offset, message in enumerate(messages[:MAX_PER_REQUEST]):
        # Microseconds apart, so messages saved together keep their order.
        db.add(CompanionMessage(
            user_id=user_id,
            role=message["role"],
            content=message["content"],
            emotional_context=message.get("emotional_context"),
            created_at=base + timedelta(microseconds=offset),
        ))
    await db.flush()
    await _prune(db, user_id)
    await db.commit()
    return min(len(messages), MAX_PER_REQUEST)


async def _prune(db: AsyncSession, user_id: str) -> None:
    total = (await db.execute(
        select(func.count()).select_from(CompanionMessage).where(CompanionMessage.user_id == user_id)
    )).scalar_one()
    extra = total - MAX_KEPT
    if extra <= 0:
        return
    oldest = (await db.execute(
        select(CompanionMessage.id)
        .where(CompanionMessage.user_id == user_id)
        .order_by(CompanionMessage.created_at)
        .limit(extra)
    )).scalars().all()
    await db.execute(delete(CompanionMessage).where(CompanionMessage.id.in_(oldest)))


def to_dict(message: CompanionMessage) -> dict[str, Any]:
    return {
        "id": str(message.id),
        "role": message.role,
        "content": message.content,
        "timestamp": message.created_at.isoformat() if message.created_at else None,
        "emotionalContext": message.emotional_context,
    }


async def recent_messages(db: AsyncSession, user_id: str, limit: Optional[int] = None) -> list[dict[str, Any]]:
    """The latest saved messages, oldest first."""
    limit = limit or RESTORE_COUNT
    rows = (await db.execute(
        select(CompanionMessage)
        .where(CompanionMessage.user_id == user_id)
        .order_by(CompanionMessage.created_at.desc())
        .limit(limit)
    )).scalars().all()
    return [to_dict(row) for row in reversed(rows)]


async def all_messages(db: AsyncSession, user_id: str) -> list[dict[str, Any]]:
    rows = (await db.execute(
        select(CompanionMessage)
        .where(CompanionMessage.user_id == user_id)
        .order_by(CompanionMessage.created_at)
    )).scalars().all()
    return [to_dict(row) for row in rows]


async def clear(db: AsyncSession, user_id: str) -> int:
    """Deletes every saved message. Returns how many were removed. Leaves the choice as it is."""
    result = await db.execute(delete(CompanionMessage).where(CompanionMessage.user_id == user_id))
    await db.commit()
    return result.rowcount or 0
