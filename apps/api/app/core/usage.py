"""
Fair-use dependency
-------------------
Put `dependencies=[Depends(limit_usage("draft"))]` on a route to apply that kind's limit before
the route runs (and before any AI is called).
"""

from fastapi import Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.config import settings
from app.core.database import get_db
from app.services.usage_service import LimitReached, consume


def limit_usage(kind: str):
    async def dependency(
        user_id: str = Depends(get_current_user_id),
        db: AsyncSession = Depends(get_db),
    ) -> None:
        if not settings.USAGE_LIMITS_ENABLED:
            return
        try:
            await consume(db, user_id, kind)
        except LimitReached as reached:
            raise HTTPException(
                status_code=429,
                detail=reached.message,
                headers={"Retry-After": str(reached.retry_after_seconds)},
            )

    return dependency
