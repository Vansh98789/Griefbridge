"""
Task Service
------------
Turns AI-extracted action items into ActionItem rows, seeds the default estate
checklist, and serializes tasks for the API.

A task with document_id = NULL is a default (checklist) task; a task with a
document_id came from an uploaded document.
"""

from datetime import date
from typing import Any, Optional
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.estate import ActionItem
from app.services.deadlines import (
    get_date_of_passing,
    refresh_suggested_due_dates,
    suggested_due_date,
    to_datetime,
)
from app.services.letter_service import LETTER_CATEGORIES
from app.services.extraction_schema import (  # noqa: F401  (re-exported for callers)
    MAX_TASKS_PER_DOCUMENT,
    VALID_CATEGORIES,
    VALID_DOCUMENT_TYPES,
    VALID_PRIORITIES,
    VALID_TIMELINES,
    normalize_action_item,
)

# The default checklist shown to every user. This is the only copy.
DEFAULT_TASKS: list[dict[str, str]] = [
    {
        "title": "Obtain certified copies of the death certificate",
        "description": "You will need multiple certified copies (typically 10–12) for banks, insurance companies, government agencies, and property transfers.",
        "category": "legal",
        "priority": "critical",
        "timeline": "week1",
        "legal_context": "Death certificates are issued by the county/municipality where the death occurred. Each copy costs $10–25.",
    },
    {
        "title": "Notify Social Security Administration",
        "description": "Report the death to stop benefit payments. Surviving spouses and dependents may be eligible for survivor benefits.",
        "category": "government",
        "priority": "critical",
        "timeline": "week1",
        "legal_context": "Call 1-800-772-1213. Overpayments must be returned.",
    },
    {
        "title": "Contact their employer",
        "description": "Notify HR to stop payroll, collect the final paycheck, and ask about life insurance, pension, and 401(k) benefits.",
        "category": "financial",
        "priority": "high",
        "timeline": "week1",
        "legal_context": "COBRA continuation coverage must be elected within 60 days.",
    },
    {
        "title": "File for probate if required",
        "description": "If the estate exceeds your state's small estate threshold, you may need to open probate proceedings.",
        "category": "legal",
        "priority": "high",
        "timeline": "month1",
        "legal_context": "Probate thresholds vary by state ($50K–$180K). Assets with named beneficiaries bypass probate.",
    },
    {
        "title": "Notify credit bureaus",
        "description": "Contact Equifax, Experian, and TransUnion to place a deceased alert and prevent identity theft.",
        "category": "financial",
        "priority": "high",
        "timeline": "month1",
        "legal_context": "Send a certified copy of the death certificate to each bureau.",
    },
    {
        "title": "Cancel or transfer subscriptions",
        "description": "Cancel streaming services, magazines, memberships. Some may have refund policies.",
        "category": "subscriptions",
        "priority": "medium",
        "timeline": "month1",
        "legal_context": "Keep records of cancellation confirmations.",
    },
    {
        "title": "File the final income tax return",
        "description": "A final federal and state tax return must be filed for the year of death.",
        "category": "financial",
        "priority": "high",
        "timeline": "month6",
        "legal_context": "Deadline is April 15 of the following year. An extension can be filed.",
    },
    {
        "title": "Memorialize or close social media accounts",
        "description": "Facebook, Instagram, LinkedIn, and other platforms have memorialization or removal request processes.",
        "category": "social_media",
        "priority": "low",
        "timeline": "month3",
        "legal_context": "Facebook allows memorialization or removal. LinkedIn has a removal-only policy.",
    },
]


def _with_suggested_date(fields: dict[str, Any], date_of_passing: Optional[date]) -> dict[str, Any]:
    """Adds a suggested due date unless the document already gave one."""
    if fields.get("due_date") is not None:
        return fields
    suggestion = suggested_due_date(date_of_passing, fields["timeline"])
    if suggestion is None:
        return fields
    return {**fields, "due_date": to_datetime(suggestion), "due_source": "suggested"}


def action_items_from_extraction(
    extracted: dict, user_id: str, document_id, date_of_passing: Optional[date] = None
) -> list[ActionItem]:
    """Build (unsaved) ActionItem rows from a document's extracted data."""
    raw_items = extracted.get("actionItems")
    if not isinstance(raw_items, list):
        return []
    items: list[ActionItem] = []
    for raw in raw_items[:MAX_TASKS_PER_DOCUMENT]:
        fields = normalize_action_item(raw)
        if fields:
            fields = _with_suggested_date(fields, date_of_passing)
            items.append(ActionItem(user_id=user_id, document_id=document_id, **fields))
    return items


async def seed_default_tasks(db: AsyncSession, user_id: str) -> None:
    """Create the default checklist once per user.

    On PostgreSQL a per-user advisory lock makes concurrent first loads safe: the second
    request waits, then sees the rows the first one committed and does nothing.
    """
    if db.get_bind().dialect.name == "postgresql":
        await db.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:uid))"), {"uid": user_id}
        )
    existing = await db.execute(
        select(ActionItem.id)
        .where(ActionItem.user_id == user_id, ActionItem.document_id.is_(None))
        .limit(1)
    )
    if existing.first() is not None:
        return
    date_of_passing = await get_date_of_passing(db, user_id)
    db.add_all([
        ActionItem(user_id=user_id, document_id=None, **_with_suggested_date(dict(task), date_of_passing))
        for task in DEFAULT_TASKS
    ])
    await db.flush()


async def ensure_checklist(db: AsyncSession, user_id: str) -> None:
    """Makes sure the user has their default checklist, and that tasks have suggested dates when
    the date of passing is known (older tasks were made before dates existed). Commits."""
    await seed_default_tasks(db, user_id)
    await refresh_suggested_due_dates(db, user_id, await get_date_of_passing(db, user_id))
    await db.commit()  # also releases the seeding lock


def action_item_to_dict(task: ActionItem) -> dict[str, Any]:
    return {
        "id": str(task.id),
        "title": task.title,
        "description": task.description or "",
        "category": task.category,
        "priority": task.priority,
        "timeline": task.timeline,
        "completed": bool(task.completed),
        "dueDate": task.due_date.date().isoformat() if task.due_date else None,
        "dueSource": task.due_source if task.due_date else None,
        # Tasks that mean contacting an institution can have a letter drafted for them.
        "canDraft": task.category in LETTER_CATEGORIES,
        "legalContext": task.legal_context,
        "sourceDocumentId": str(task.document_id) if task.document_id else None,
    }
