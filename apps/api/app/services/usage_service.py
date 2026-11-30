"""
Usage service
-------------
Fair use: how much one person can ask of the AI services in a minute and in a day.

The AI services run on free tiers with shared quotas, so one person (or one runaway script) could
use them up for everyone. These limits are meant to be far above anything a person does in
ordinary use. They protect the service; they are not there to ration people.

How it works: every use is written to `usage_events`, and a limit is a count of recent events. That
makes it hold across restarts and across the web app and the API (the web app asks the API before
it calls Gemini). The check is made before the AI is called, and a use is recorded even if the AI
call later fails, which keeps the quota safe from a loop that keeps retrying.

When a limit is reached the message is calm, says when it will lift, and never blames the person.
"""

import math
from dataclasses import dataclass
from datetime import datetime, timedelta
from typing import Any, Optional

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models.usage import UsageEvent

DAY = timedelta(hours=24)
MINUTE = timedelta(minutes=1)
# Records older than this are no longer needed for any limit and are removed as new ones are written.
KEEP_FOR = timedelta(hours=25)

SUPPORT_LINE = " If you need to talk to someone right now, please reach out to a person you trust or a local support line."


@dataclass(frozen=True)
class Limit:
    per_minute: int
    per_day: int
    label: str  # what is counted, in plain words ("conversation messages")
    show: bool = True  # shown on the Settings page; internal kinds are not


# Generous on purpose. The Companion's limit is the highest, because someone in distress may talk
# for hours.
LIMITS: dict[str, Limit] = {
    "chat": Limit(12, 300, "conversation messages"),
    "estate_upload": Limit(5, 30, "documents"),
    "vault_upload": Limit(10, 100, "memories"),
    "draft": Limit(5, 20, "letter drafts"),
    # Used behind the scenes, so not listed for people:
    "vault_search": Limit(30, 600, "memory searches", show=False),
    "caption_edit": Limit(20, 100, "note edits", show=False),
}


class LimitReached(Exception):
    def __init__(self, kind: str, window: str, retry_after_seconds: int, message: str):
        super().__init__(message)
        self.kind = kind
        self.window = window  # "minute" or "day"
        self.retry_after_seconds = retry_after_seconds
        self.message = message


def _now() -> datetime:
    return datetime.utcnow()


def scaled(limit: Limit) -> Limit:
    """The limit after USAGE_LIMIT_MULTIPLIER is applied (never below 1)."""
    factor = settings.USAGE_LIMIT_MULTIPLIER
    if factor <= 0 or not math.isfinite(factor):
        factor = 1.0
    return Limit(
        per_minute=max(1, math.ceil(limit.per_minute * factor)),
        per_day=max(1, math.ceil(limit.per_day * factor)),
        label=limit.label,
        show=limit.show,
    )


def describe_wait(seconds: int) -> str:
    """'a moment', 'about 40 seconds', 'about 5 minutes', 'about 3 hours'."""
    if seconds <= 5:
        return "a moment"
    if seconds < 90:
        return f"about {seconds} seconds"
    minutes = math.ceil(seconds / 60)
    if minutes < 90:
        return f"about {minutes} minutes"
    hours = math.ceil(seconds / 3600)
    return f"about {hours} hours"


def _message(kind: str, window: str, label: str, wait: str) -> str:
    if window == "minute":
        return f"You're going a little quicker than we can keep up with. Please wait {wait} and try again."
    message = (
        f"You've reached today's limit for {label}. It keeps this service free and fair for "
        f"everyone, and it lifts in {wait}."
    )
    return message + SUPPORT_LINE if kind == "chat" else message


def _wait_seconds(times: list[datetime], limit: int, window: timedelta, now: datetime) -> int:
    """Seconds until enough of the recent uses age out for one more to be allowed."""
    expiring = times[len(times) - limit]  # the use whose expiry brings the count back under the limit
    return max(1, math.ceil((expiring + window - now).total_seconds()))


async def consume(db: AsyncSession, user_id: str, kind: str, now: Optional[datetime] = None) -> None:
    """Records one use, or raises LimitReached if the person is over a limit. Commits."""
    if kind not in LIMITS:
        raise ValueError(f"Unknown usage kind: {kind}")
    limit = scaled(LIMITS[kind])
    now = now or _now()

    times = list((await db.execute(
        select(UsageEvent.created_at)
        .where(UsageEvent.user_id == user_id, UsageEvent.kind == kind, UsageEvent.created_at > now - DAY)
        .order_by(UsageEvent.created_at)
    )).scalars().all())
    last_minute = [t for t in times if t > now - MINUTE]

    if len(times) >= limit.per_day:
        wait = _wait_seconds(times, limit.per_day, DAY, now)
        raise LimitReached(kind, "day", wait, _message(kind, "day", limit.label, describe_wait(wait)))
    if len(last_minute) >= limit.per_minute:
        wait = _wait_seconds(last_minute, limit.per_minute, MINUTE, now)
        raise LimitReached(kind, "minute", wait, _message(kind, "minute", limit.label, describe_wait(wait)))

    db.add(UsageEvent(user_id=user_id, kind=kind, created_at=now))
    await db.execute(
        delete(UsageEvent).where(
            UsageEvent.user_id == user_id, UsageEvent.kind == kind, UsageEvent.created_at < now - KEEP_FOR
        )
    )
    await db.commit()


async def usage_summary(db: AsyncSession, user_id: str, now: Optional[datetime] = None) -> list[dict[str, Any]]:
    """What the person has used today, for the kinds that are shown to people."""
    now = now or _now()
    summary = []
    for kind, base in LIMITS.items():
        if not base.show:
            continue
        limit = scaled(base)
        used = (await db.execute(
            select(UsageEvent.created_at).where(
                UsageEvent.user_id == user_id, UsageEvent.kind == kind, UsageEvent.created_at > now - DAY
            )
        )).scalars().all()
        summary.append({
            "kind": kind,
            "label": limit.label,
            "usedToday": len(used),
            "perDay": limit.per_day,
            "perMinute": limit.per_minute,
        })
    return summary
