"""
Usage Router
------------
Lets a person see their own fair-use numbers, and lets the web app count a conversation message
before it calls Gemini (the chat routes call Gemini directly, not through this API).
"""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.config import settings
from app.core.database import get_db
from app.services.usage_service import LimitReached, consume, usage_summary

router = APIRouter(prefix="/api/usage", tags=["usage"])


class ConsumeRequest(BaseModel):
    # Only conversation messages are counted this way; every other kind is counted by the API
    # route that does the work.
    kind: Literal["chat"]


@router.get("")
async def get_usage(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """What the signed-in person has used today, and the limits."""
    return {"enabled": settings.USAGE_LIMITS_ENABLED, "usage": await usage_summary(db, user_id)}


@router.post("/consume")
async def consume_usage(
    body: ConsumeRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Count one conversation message. Answers 429 with a calm message if a limit is reached."""
    if not settings.USAGE_LIMITS_ENABLED:
        return {"allowed": True}
    try:
        await consume(db, user_id, body.kind)
    except LimitReached as reached:
        raise HTTPException(
            status_code=429,
            detail=reached.message,
            headers={"Retry-After": str(reached.retry_after_seconds)},
        )
    return {"allowed": True}
