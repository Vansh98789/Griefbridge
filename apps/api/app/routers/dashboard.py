"""
Dashboard Router
----------------
One call that gives the dashboard everything it shows.
"""

from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.services.insights import build_dashboard_summary, resolve_today
from app.services.task_service import ensure_checklist

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


@router.get("/summary")
async def get_summary(
    today: Optional[date] = Query(default=None, description="The user's local date, YYYY-MM-DD"),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Counts, progress, what to look at next, and active alerts."""
    await ensure_checklist(db, user_id)
    return await build_dashboard_summary(db, user_id, resolve_today(today))
