"""
Insights
--------
Works out notifications and the dashboard summary from the user's tasks and documents.
Nothing here calls an AI. Wording is deliberately calm: no alarm, no pressure.
"""

from datetime import date, datetime, timedelta
from typing import Any, Optional

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.estate import ActionItem, EstateDocument
from app.models.memory import MemoryItem
from app.models.notification import NotificationDismissal
from app.services.deadlines import DUE_SOON_DAYS, days_until
from app.services.estate_insights import expiring_dates
from app.services.task_service import action_item_to_dict

MAX_NOTIFICATIONS = 20
PRIORITY_RANK = {"critical": 0, "high": 1, "medium": 2, "low": 3}
# Alerts that are important enough to appear in the bell. Lower-urgency ones stay on the estate page.
BELL_ALERT_URGENCIES = {"critical", "high"}
# How far the browser's own idea of "today" may differ from the server's before it is ignored.
MAX_CLOCK_DIFFERENCE_DAYS = 2


def resolve_today(client_today: Optional[date]) -> date:
    """The user's local date if the browser sent a believable one, otherwise the server's."""
    server_today = date.today()
    if client_today and abs((client_today - server_today).days) <= MAX_CLOCK_DIFFERENCE_DAYS:
        return client_today
    return server_today


def friendly_date(day: date) -> str:
    return f"{day.strftime('%b')} {day.day}"


def _when(days: int) -> str:
    if days == 0:
        return "today"
    if days == 1:
        return "tomorrow"
    return f"in {days} days"


def active_alerts(documents: list[EstateDocument]) -> list[dict[str, Any]]:
    """Every alert the user has not dismissed, with enough to find it again."""
    alerts: list[dict[str, Any]] = []
    for doc in documents:
        data = doc.extracted_data if isinstance(doc.extracted_data, dict) else {}
        anomalies = data.get("anomalies")
        if not isinstance(anomalies, list):
            continue
        for index, anomaly in enumerate(anomalies):
            if not isinstance(anomaly, dict) or anomaly.get("dismissed"):
                continue
            alerts.append({
                "documentId": str(doc.id),
                "fileName": doc.file_name,
                "index": index,
                "description": anomaly.get("description") or "",
                "urgency": anomaly.get("urgency") or "medium",
                "suggestedAction": anomaly.get("suggestedAction") or "",
            })
    return alerts


def _task_notification(task: ActionItem, today: date) -> dict[str, Any]:
    due = task.due_date.date()
    days = days_until(task.due_date, today)
    key = f"task:{task.id}:{due.isoformat()}"
    if days < 0:
        if task.due_source == "document":
            body = f"Your document gave {friendly_date(due)} as the deadline. It may be worth a look when you can."
        elif task.due_source == "manual":
            body = f"You set {friendly_date(due)} for this. Move the date if you need more time."
        else:
            body = f"It was suggested for {friendly_date(due)}. There's no rush, but it may be worth a look when you're ready."
        return {"key": key, "kind": "task_past", "severity": "attention",
                "title": f"\u201c{task.title}\u201d has passed its date",
                "body": body, "href": "/tasks", "_rank": (1, days)}
    return {"key": key, "kind": "task_soon", "severity": "gentle",
            "title": f"\u201c{task.title}\u201d is coming up",
            "body": f"Aimed for {_when(days)} ({friendly_date(due)}).",
            "href": "/tasks", "_rank": (2, days)}


async def build_notifications(db: AsyncSession, user_id: str, today: date) -> list[dict[str, Any]]:
    horizon = today + timedelta(days=DUE_SOON_DAYS)
    tasks = (await db.execute(
        select(ActionItem).where(
            ActionItem.user_id == user_id,
            ActionItem.completed.is_(False),
            ActionItem.due_date.is_not(None),
        )
    )).scalars().all()
    documents = (await db.execute(
        select(EstateDocument).where(EstateDocument.user_id == user_id)
    )).scalars().all()

    items = [
        _task_notification(task, today) for task in tasks if task.due_date.date() <= horizon
    ]
    for alert in active_alerts(documents):
        if alert["urgency"] not in BELL_ALERT_URGENCIES:
            continue
        critical = alert["urgency"] == "critical"
        items.append({
            "key": f"alert:{alert['documentId']}:{alert['index']}",
            "kind": "alert",
            "severity": "attention" if critical else "gentle",
            "title": alert["description"][:160],
            "body": alert["suggestedAction"][:200] or f"From {alert['fileName']}",
            "href": "/estate",
            "_rank": (0 if critical else 3, 0),
        })

    for expiry in expiring_dates(list(documents), today):
        if expiry["status"] != "soon":
            continue
        items.append({
            "key": expiry["key"],
            "kind": "expiry",
            "severity": "gentle",
            "title": f"\u201c{expiry['label']}\u201d is coming up",
            "body": expiry["message"],
            "href": "/estate",
            "_rank": (3, expiry["daysLeft"]),
        })
    dismissed = set((await db.execute(
        select(NotificationDismissal.key).where(NotificationDismissal.user_id == user_id)
    )).scalars().all())
    items = [item for item in items if item["key"] not in dismissed]

    items.sort(key=lambda item: item["_rank"])
    for item in items:
        del item["_rank"]
    return items[:MAX_NOTIFICATIONS]


def _next_up_key(task: ActionItem):
    # Tasks with a date first (soonest first), then by priority, then oldest first.
    return (
        task.due_date is None,
        task.due_date.date() if task.due_date else date.max,
        PRIORITY_RANK.get(task.priority, 2),
        task.created_at or datetime.min,
    )


async def build_dashboard_summary(db: AsyncSession, user_id: str, today: date) -> dict[str, Any]:
    async def count(model) -> int:
        return (await db.execute(
            select(func.count()).select_from(model).where(model.user_id == user_id)
        )).scalar_one()

    tasks = (await db.execute(
        select(ActionItem).where(ActionItem.user_id == user_id)
    )).scalars().all()
    documents = (await db.execute(
        select(EstateDocument).where(EstateDocument.user_id == user_id)
    )).scalars().all()

    open_tasks = [t for t in tasks if not t.completed]
    horizon = today + timedelta(days=DUE_SOON_DAYS)
    dated = [t for t in open_tasks if t.due_date is not None]
    overdue = [t for t in dated if t.due_date.date() < today]
    due_soon = [t for t in dated if today <= t.due_date.date() <= horizon]

    alerts = active_alerts(documents)
    alerts.sort(key=lambda a: {"critical": 0, "high": 1, "medium": 2}.get(a["urgency"], 3))

    return {
        "documents": len(documents),
        "memories": await count(MemoryItem),
        "tasks": {
            "total": len(tasks),
            "completed": len(tasks) - len(open_tasks),
            "overdue": len(overdue),
            "dueSoon": len(due_soon),
        },
        "nextUp": [action_item_to_dict(t) for t in sorted(open_tasks, key=_next_up_key)[:3]],
        "alerts": {"count": len(alerts), "top": alerts[:2]},
    }
