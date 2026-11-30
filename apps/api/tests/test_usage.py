from datetime import datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.config import settings
from app.models.usage import UsageEvent
from app.services import usage_service
from app.services.usage_service import Limit, describe_wait, scaled
from tests.helpers import JPEG

T0 = datetime(2026, 11, 29, 12, 0, 0)


@pytest.fixture
def clock(monkeypatch):
    """Turns limits on and lets a test move time."""
    monkeypatch.setattr(settings, "USAGE_LIMITS_ENABLED", True)
    state = {"now": T0}
    monkeypatch.setattr(usage_service, "_now", lambda: state["now"])
    return state


@pytest.fixture
def small_limits(monkeypatch):
    monkeypatch.setitem(usage_service.LIMITS, "chat", Limit(3, 5, "conversation messages"))
    monkeypatch.setitem(usage_service.LIMITS, "vault_upload", Limit(2, 4, "memories"))


async def consume(client):
    return await client.post("/api/usage/consume", json={"kind": "chat"})


async def event_count(engine, user_id=None):
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        query = select(func.count()).select_from(UsageEvent)
        if user_id:
            query = query.where(UsageEvent.user_id == user_id)
        return (await session.execute(query)).scalar_one()


# ---------- minute and day limits ----------
async def test_a_person_can_use_the_service_up_to_the_minute_limit(client, clock, small_limits):
    for _ in range(3):
        assert (await consume(client)).status_code == 200


async def test_going_over_the_minute_limit_is_a_calm_429_with_retry_after(client, clock, small_limits):
    for _ in range(3):
        await consume(client)
    response = await consume(client)
    assert response.status_code == 429
    assert response.headers["retry-after"] == "60"
    detail = response.json()["detail"]
    assert "Please wait" in detail and "about" in detail
    assert "fault" not in detail.lower() and "abuse" not in detail.lower()


async def test_the_minute_limit_lifts_as_time_passes(client, clock, small_limits):
    for _ in range(3):
        await consume(client)
    assert (await consume(client)).status_code == 429
    clock["now"] = T0 + timedelta(seconds=61)
    assert (await consume(client)).status_code == 200


async def test_the_wait_shrinks_as_the_oldest_use_ages(client, clock, small_limits):
    await consume(client)
    clock["now"] = T0 + timedelta(seconds=20)
    await consume(client)
    await consume(client)
    clock["now"] = T0 + timedelta(seconds=30)
    response = await consume(client)
    assert response.status_code == 429
    assert response.headers["retry-after"] == "30"  # the first use leaves the minute at T0 + 60s


async def test_the_day_limit_blocks_and_says_when_it_lifts(client, clock, small_limits):
    # Spread the uses out so the minute limit is never the one that is hit.
    for hours in (0, 1, 2, 3, 4):
        clock["now"] = T0 + timedelta(hours=hours)
        assert (await consume(client)).status_code == 200
    clock["now"] = T0 + timedelta(hours=5)
    response = await consume(client)
    assert response.status_code == 429
    # The first use (T0) leaves the 24-hour window at T0 + 24h, which is 19 hours from now.
    assert response.headers["retry-after"] == str(19 * 3600)
    assert "today's limit" in response.json()["detail"] and "about 19 hours" in response.json()["detail"]
    clock["now"] = T0 + timedelta(hours=24, seconds=1)
    assert (await consume(client)).status_code == 200


async def test_the_retry_after_for_the_day_limit_uses_the_use_that_frees_a_slot(client, clock, small_limits):
    for hours in (0, 1, 2, 3, 4):
        clock["now"] = T0 + timedelta(hours=hours)
        await consume(client)
    clock["now"] = T0 + timedelta(hours=10)
    response = await consume(client)
    assert response.headers["retry-after"] == str(14 * 3600)


async def test_only_conversation_messages_mention_a_support_line(client, clock, small_limits, fake_ai):
    for hours in (0, 1, 2, 3, 4):
        clock["now"] = T0 + timedelta(hours=hours)
        await consume(client)
    clock["now"] = T0 + timedelta(hours=5)
    assert "person you trust" in (await consume(client)).json()["detail"]

    for index in range(4):
        clock["now"] = T0 + timedelta(hours=10 + index)
        upload = await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})
        assert upload.status_code == 200
    clock["now"] = T0 + timedelta(hours=14)
    blocked = await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    assert blocked.status_code == 429
    assert "support line" not in blocked.json()["detail"]


# ---------- who and what is counted ----------
async def test_each_person_has_their_own_count(client, clock, small_limits, current_user):
    for _ in range(3):
        await consume(client)
    assert (await consume(client)).status_code == 429
    current_user["id"] = "user_B"
    assert (await consume(client)).status_code == 200


async def test_each_kind_has_its_own_count(client, clock, small_limits, fake_ai):
    for _ in range(3):
        await consume(client)
    assert (await consume(client)).status_code == 429
    response = await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    assert response.status_code == 200


async def test_only_chat_can_be_counted_through_the_consume_endpoint(client, clock):
    response = await client.post("/api/usage/consume", json={"kind": "draft"})
    assert response.status_code == 422
    response = await client.post("/api/usage/consume", json={"kind": "nonsense"})
    assert response.status_code == 422


# ---------- routes ----------
async def test_a_limited_upload_is_refused_before_any_ai_is_called_and_nothing_is_saved(
    client, clock, small_limits, fake_ai, engine
):
    for _ in range(2):
        assert (await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})).status_code == 200
    described = len(fake_ai["calls"]["describe"])
    embedded = len(fake_ai["calls"]["embed"])
    blocked = await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    assert blocked.status_code == 429 and "Retry-After" in blocked.headers
    assert len(fake_ai["calls"]["describe"]) == described and len(fake_ai["calls"]["embed"]) == embedded
    assert len((await client.get("/api/vault/memories")).json()["memories"]) == 2


async def test_estate_upload_draft_and_search_are_limited_too(client, clock, monkeypatch, fake_ai):
    from tests.helpers import DOCX_MIME, make_docx

    monkeypatch.setitem(usage_service.LIMITS, "estate_upload", Limit(1, 5, "documents"))
    monkeypatch.setitem(usage_service.LIMITS, "vault_search", Limit(1, 5, "memory searches", show=False))
    monkeypatch.setitem(usage_service.LIMITS, "draft", Limit(1, 5, "letter drafts"))
    monkeypatch.setitem(usage_service.LIMITS, "caption_edit", Limit(1, 5, "note edits", show=False))

    docx = ("a.docx", make_docx(["Policy"]), DOCX_MIME)
    assert (await client.post("/api/estate/upload", files={"file": docx})).status_code == 200
    assert (await client.post("/api/estate/upload", files={"file": docx})).status_code == 429

    assert (await client.post("/api/vault/search", json={"query": "fishing"})).status_code == 200
    assert (await client.post("/api/vault/search", json={"query": "fishing"})).status_code == 429

    task_id = (await client.get("/api/estate/tasks")).json()["tasks"][0]["id"]
    first = await client.post(f"/api/estate/tasks/{task_id}/draft/generate", json={})
    assert first.status_code != 429
    assert (await client.post(f"/api/estate/tasks/{task_id}/draft/generate", json={})).status_code == 429

    memory = (await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})).json()
    memory_id = memory.get("memory", memory).get("id")
    url = f"/api/vault/memories/{memory_id}"
    assert (await client.patch(url, json={"caption": "one"})).status_code != 429
    assert (await client.patch(url, json={"caption": "two"})).status_code == 429


async def test_reading_things_is_never_limited(client, clock, small_limits):
    for _ in range(30):
        assert (await client.get("/api/vault/memories")).status_code == 200
        assert (await client.get("/api/estate/tasks")).status_code == 200


# ---------- the numbers people see ----------
async def test_the_summary_lists_only_the_shown_kinds_with_todays_use(client, clock, small_limits):
    await consume(client)
    await consume(client)
    body = (await client.get("/api/usage")).json()
    assert body["enabled"] is True
    kinds = {row["kind"]: row for row in body["usage"]}
    assert set(kinds) == {"chat", "estate_upload", "vault_upload", "draft"}
    assert kinds["chat"]["usedToday"] == 2 and kinds["chat"]["perDay"] == 5 and kinds["chat"]["perMinute"] == 3
    assert kinds["chat"]["label"] == "conversation messages"


async def test_yesterdays_use_is_not_counted_today(client, clock, small_limits):
    await consume(client)
    clock["now"] = T0 + timedelta(hours=25)
    kinds = {row["kind"]: row for row in (await client.get("/api/usage")).json()["usage"]}
    assert kinds["chat"]["usedToday"] == 0


# ---------- settings ----------
def test_the_multiplier_scales_limits_and_never_goes_below_one(monkeypatch):
    base = Limit(12, 300, "x")
    monkeypatch.setattr(settings, "USAGE_LIMIT_MULTIPLIER", 2.0)
    assert (scaled(base).per_minute, scaled(base).per_day) == (24, 600)
    monkeypatch.setattr(settings, "USAGE_LIMIT_MULTIPLIER", 0.001)
    assert (scaled(base).per_minute, scaled(base).per_day) == (1, 1)
    monkeypatch.setattr(settings, "USAGE_LIMIT_MULTIPLIER", 0)
    assert scaled(base).per_minute == 12  # a nonsense value falls back to the normal limit


async def test_the_multiplier_applies_to_requests(client, clock, small_limits, monkeypatch):
    monkeypatch.setattr(settings, "USAGE_LIMIT_MULTIPLIER", 2.0)
    for _ in range(6):
        assert (await consume(client)).status_code == 200
    assert (await consume(client)).status_code == 429


async def test_switching_limits_off_allows_everything_and_records_nothing(client, monkeypatch, small_limits, engine):
    monkeypatch.setattr(settings, "USAGE_LIMITS_ENABLED", False)
    for _ in range(10):
        assert (await consume(client)).status_code == 200
    assert await event_count(engine) == 0
    assert (await client.get("/api/usage")).json()["enabled"] is False


# ---------- housekeeping ----------
async def test_old_records_are_removed_as_new_ones_are_written(client, clock, small_limits, engine):
    await consume(client)
    clock["now"] = T0 + timedelta(hours=26)
    await consume(client)
    assert await event_count(engine, "user_A") == 1


async def test_deleting_the_account_clears_usage_and_does_not_report_it(client, clock, small_limits, engine):
    for _ in range(3):
        await consume(client)
    assert (await consume(client)).status_code == 429
    response = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert response.status_code == 200
    assert set(response.json()["removed"]) == {
        "drafts", "tasks", "documents", "memories", "profile", "conversations", "dismissedNotifications", "files",
    }
    assert await event_count(engine, "user_A") == 0
    assert (await consume(client)).status_code == 200


# ---------- wording ----------
def test_waits_are_described_in_plain_words():
    assert describe_wait(3) == "a moment"
    assert describe_wait(40) == "about 40 seconds"
    assert describe_wait(300) == "about 5 minutes"
    assert describe_wait(3 * 3600) == "about 3 hours"
