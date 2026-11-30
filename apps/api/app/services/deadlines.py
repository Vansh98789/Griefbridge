"""
Deadlines
---------
Real dates for tasks. Three sources, in order of trust:

1. "manual"    the user chose the date
2. "document"  an uploaded document states a deadline date
3. "suggested" worked out from the date of passing and the task's timeline bucket

Only suggested dates are ever recalculated automatically. A date the user set, or one stated in
a document, is never overwritten.
"""

from datetime import date, datetime, time, timedelta
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.estate import ActionItem
from app.models.profile import UserProfile
from app.services.extraction_schema import (  # noqa: F401  (re-exported for callers)
    EARLIEST_DATE,
    LATEST_DATE,
    parse_iso_date,
)

# How long after the date of passing each timeline bucket ends.
TIMELINE_DAYS = {"week1": 7, "month1": 30, "month3": 90, "month6": 182, "year1": 365}

DUE_SOURCES = {"document", "suggested", "manual"}
# A task is "due soon" when its date is within this many days.
DUE_SOON_DAYS = 7

def to_datetime(day: date) -> datetime:
    """Dates are stored in a DateTime column at midnight."""
    return datetime.combine(day, time.min)


def suggested_due_date(date_of_passing: Optional[date], timeline: str) -> Optional[date]:
    """The suggested date for a task, or None if the date of passing or timeline is unknown."""
    days = TIMELINE_DAYS.get(timeline)
    if date_of_passing is None or days is None:
        return None
    return date_of_passing + timedelta(days=days)


async def get_date_of_passing(db: AsyncSession, user_id: str) -> Optional[date]:
    result = await db.execute(
        select(UserProfile.date_of_passing).where(UserProfile.user_id == user_id)
    )
    return result.scalar_one_or_none()


def _set_suggested(task: ActionItem, date_of_passing: Optional[date]) -> bool:
    """Gives a task its suggested date. Returns True if the task changed."""
    suggestion = suggested_due_date(date_of_passing, task.timeline)
    new_due = to_datetime(suggestion) if suggestion else None
    new_source = "suggested" if suggestion else None
    if task.due_date == new_due and task.due_source == new_source:
        return False
    task.due_date = new_due
    task.due_source = new_source
    return True


async def refresh_suggested_due_dates(
    db: AsyncSession, user_id: str, date_of_passing: Optional[date]
) -> int:
    """Recalculates the suggested date on every task that does not have a manual or document
    date. Call this when the date of passing changes, and to fill in dates on older tasks.
    Returns how many tasks changed. Does not commit."""
    result = await db.execute(select(ActionItem).where(ActionItem.user_id == user_id))
    changed = 0
    for task in result.scalars().all():
        if task.due_source in ("manual", "document"):
            continue
        if _set_suggested(task, date_of_passing):
            changed += 1
    return changed


def reset_to_suggested(task: ActionItem, date_of_passing: Optional[date]) -> None:
    """Drops a manual or document date and goes back to the suggestion (or no date)."""
    task.due_date = None
    task.due_source = None
    _set_suggested(task, date_of_passing)


def days_until(due: datetime, today: date) -> int:
    """Whole days from today to the due date. Negative once the date has passed."""
    return (due.date() - today).days
