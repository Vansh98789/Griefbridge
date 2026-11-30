from datetime import datetime, timedelta

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.models.conversation import CompanionMessage, UserPreference
from app.services import conversation_service

CONTEXT = {"detectedEmotion": "grief", "distressLevel": 7, "mode": "support"}


def exchange(user="I miss her.", reply="I'm here with you."):
    return {"messages": [
        {"role": "user", "content": user},
        {"role": "assistant", "content": reply, "emotionalContext": CONTEXT},
    ]}


async def turn_on(client):
    return await client.put("/api/conversations/settings", json={"enabled": True})


async def count(engine, user_id=None):
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        query = select(func.count()).select_from(CompanionMessage)
        if user_id:
            query = query.where(CompanionMessage.user_id == user_id)
        return (await session.execute(query)).scalar_one()


# ---------- off by default ----------
async def test_saving_is_off_for_a_new_person(client):
    body = (await client.get("/api/conversations")).json()
    assert body == {"enabled": False, "savedCount": 0, "messages": []}


async def test_nothing_is_stored_while_saving_is_off_and_the_server_says_so(client, engine):
    response = await client.post("/api/conversations/messages", json=exchange())
    assert response.status_code == 200 and response.json() == {"saved": 0}
    assert await count(engine) == 0


# ---------- turning it on ----------
async def test_turning_saving_on_then_saving_and_getting_it_back(client):
    assert (await turn_on(client)).json() == {"enabled": True, "savedCount": 0}
    assert (await client.post("/api/conversations/messages", json=exchange())).json() == {"saved": 2}
    body = (await client.get("/api/conversations")).json()
    assert body["enabled"] is True and body["savedCount"] == 2
    first, second = body["messages"]
    assert (first["role"], first["content"]) == ("user", "I miss her.")
    assert first["emotionalContext"] is None
    assert (second["role"], second["content"]) == ("assistant", "I'm here with you.")
    assert second["emotionalContext"] == CONTEXT


async def test_messages_come_back_in_the_order_they_were_written(client):
    await turn_on(client)
    for index in range(3):
        await client.post("/api/conversations/messages", json=exchange(f"question {index}", f"answer {index}"))
    contents = [m["content"] for m in (await client.get("/api/conversations")).json()["messages"]]
    assert contents == ["question 0", "answer 0", "question 1", "answer 1", "question 2", "answer 2"]


async def test_only_the_latest_messages_are_brought_back(client, monkeypatch):
    monkeypatch.setattr(conversation_service, "RESTORE_COUNT", 4)
    await turn_on(client)
    for index in range(4):
        await client.post("/api/conversations/messages", json=exchange(f"q{index}", f"a{index}"))
    body = (await client.get("/api/conversations")).json()
    assert [m["content"] for m in body["messages"]] == ["q2", "a2", "q3", "a3"]
    assert body["savedCount"] == 8


async def test_the_users_emotional_context_is_only_kept_for_the_companions_replies(client):
    await turn_on(client)
    await client.post("/api/conversations/messages", json={"messages": [
        {"role": "user", "content": "hello", "emotionalContext": CONTEXT},
    ]})
    [message] = (await client.get("/api/conversations")).json()["messages"]
    assert message["emotionalContext"] is None


# ---------- turning it off ----------
async def test_turning_saving_off_stops_saving_hides_it_but_does_not_delete(client, engine):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange())
    off = (await client.put("/api/conversations/settings", json={"enabled": False})).json()
    assert off == {"enabled": False, "savedCount": 2}
    assert (await client.post("/api/conversations/messages", json=exchange("again", "again"))).json() == {"saved": 0}
    body = (await client.get("/api/conversations")).json()
    assert body["messages"] == [] and body["savedCount"] == 2  # not shown, still there until deleted
    await turn_on(client)
    assert len((await client.get("/api/conversations")).json()["messages"]) == 2


async def test_the_person_can_delete_everything_saved_and_repeat_it(client, engine):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange())
    assert (await client.delete("/api/conversations")).json() == {"removed": 2}
    assert (await client.delete("/api/conversations")).json() == {"removed": 0}
    body = (await client.get("/api/conversations")).json()
    assert body["enabled"] is True and body["savedCount"] == 0 and body["messages"] == []


# ---------- limits ----------
async def test_old_messages_are_dropped_beyond_the_most_recent(client, monkeypatch, engine):
    monkeypatch.setattr(conversation_service, "MAX_KEPT", 6)
    await turn_on(client)
    for index in range(5):
        await client.post("/api/conversations/messages", json=exchange(f"q{index}", f"a{index}"))
    assert await count(engine, "user_A") == 6
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        kept = await conversation_service.all_messages(session, "user_A")
    assert [m["content"] for m in kept] == ["q2", "a2", "q3", "a3", "q4", "a4"]


@pytest.mark.parametrize("payload", [
    {"messages": []},
    {"messages": [{"role": "user", "content": "x"}] * 5},
    {"messages": [{"role": "system", "content": "x"}]},
    {"messages": [{"role": "user", "content": "   "}]},
    {"messages": [{"role": "user", "content": "x" * 4001}]},
    {"messages": [{"role": "assistant", "content": "x", "emotionalContext": {"detectedEmotion": "rage", "distressLevel": 3, "mode": "support"}}]},
    {"messages": [{"role": "assistant", "content": "x", "emotionalContext": {"detectedEmotion": "calm", "distressLevel": 11, "mode": "support"}}]},
    {},
])
async def test_bad_messages_are_refused(client, payload):
    await turn_on(client)
    assert (await client.post("/api/conversations/messages", json=payload)).status_code == 422


async def test_the_setting_must_be_a_real_yes_or_no(client):
    for value in ("yes", 1, None):
        assert (await client.put("/api/conversations/settings", json={"enabled": value})).status_code == 422


# ---------- privacy ----------
async def test_each_person_has_their_own_conversation_and_setting(client, current_user):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange("private words", "reply"))
    current_user["id"] = "user_B"
    body = (await client.get("/api/conversations")).json()
    assert body == {"enabled": False, "savedCount": 0, "messages": []}
    assert (await client.post("/api/conversations/messages", json=exchange())).json() == {"saved": 0}
    assert (await client.delete("/api/conversations")).json() == {"removed": 0}
    current_user["id"] = "user_A"
    assert (await client.get("/api/conversations")).json()["savedCount"] == 2


async def test_saved_conversations_are_in_the_export(client):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange())
    data = (await client.get("/api/account/export")).json()
    assert [m["content"] for m in data["conversations"]] == ["I miss her.", "I'm here with you."]


async def test_removing_everything_removes_saved_conversations_and_the_choice(client, engine):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange())
    response = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert response.status_code == 200 and response.json()["removed"]["conversations"] == 2
    assert await count(engine, "user_A") == 0
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with sessions() as session:
        left = (await session.execute(select(func.count()).select_from(UserPreference))).scalar_one()
    assert left == 0
    assert (await client.get("/api/conversations")).json()["enabled"] is False


async def test_saving_stamps_messages_in_order_even_within_one_request(client):
    await turn_on(client)
    await client.post("/api/conversations/messages", json=exchange("first", "second"))
    messages = (await client.get("/api/conversations")).json()["messages"]
    stamps = [datetime.fromisoformat(m["timestamp"]) for m in messages]
    assert stamps[1] - stamps[0] == timedelta(microseconds=1)
