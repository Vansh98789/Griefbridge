"""
Notifications Router
--------------------
The bell in the top bar. Notifications are worked out from the user's tasks and documents each
time they are asked for; only dismissals are stored.
"""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.models.notification import NotificationDismissal
from app.services.insights import build_notifications, resolve_today
from app.services.task_service import ensure_checklist

router = APIRouter(prefix="/api/notifications", tags=["notifications"])


class DismissRequest(BaseModel):
    keys: list[str] = Field(min_length=1, max_length=50)


@router.get("")
async def get_notifications(
    today: Optional[date] = Query(default=None, description="The user's local date, YYYY-MM-DD"),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """What deserves a gentle look right now: tasks coming up or past their date, and important alerts."""
    await ensure_checklist(db, user_id)  # so the answer doesn't depend on which page was opened first
    return {"notifications": await build_notifications(db, user_id, resolve_today(today))}


@router.post("/dismiss")
async def dismiss_notifications(
    body: DismissRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Close one or more notifications. They come back only if the situation changes."""
    keys = {key[:200] for key in body.keys if key.strip()}
    existing = set((await db.execute(
        select(NotificationDismissal.key).where(
            NotificationDismissal.user_id == user_id,
            NotificationDismissal.key.in_(keys),
        )
    )).scalars().all())
    for key in keys - existing:
        db.add(NotificationDismissal(user_id=user_id, key=key))
    try:
        await db.commit()
    except IntegrityError:
        # A second request added the same key at the same moment; the result is the same.
        await db.rollback()
    return {"success": True}
