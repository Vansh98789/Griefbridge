from datetime import date, timedelta

from tests.helpers import DOCX_MIME, make_docx

TODAY = date.today()


def days(n):
    return (TODAY + timedelta(days=n)).isoformat()


async def tasks(client):
    return (await client.get("/api/estate/tasks")).json()["tasks"]


async def set_date(client, task, due, **extra):
    response = await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": due, **extra})
    assert response.status_code == 200
    return response.json()["task"]


async def bell(client, **params):
    response = await client.get("/api/notifications", params=params)
    assert response.status_code == 200
    return response.json()["notifications"]


async def upload_with_alerts(client, fake_ai, anomalies):
    fake_ai["state"]["extraction"]["anomalies"] = anomalies
    response = await client.post(
        "/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy"]), DOCX_MIME)})
    assert response.status_code == 200
    return response.json()["document"]


async def test_a_new_user_has_nothing_to_look_at(client):
    await tasks(client)
    assert await bell(client) == []


async def test_a_task_due_soon_gets_a_gentle_heads_up(client):
    task = (await tasks(client))[0]
    await set_date(client, task, days(3))
    [note] = await bell(client)
    assert note["kind"] == "task_soon" and note["severity"] == "gentle"
    assert task["title"] in note["title"] and "coming up" in note["title"]
    assert "in 3 days" in note["body"]
    assert note["key"] == f"task:{task['id']}:{days(3)}" and note["href"] == "/tasks"


async def test_today_and_tomorrow_are_worded_naturally(client):
    first, second = (await tasks(client))[:2]
    await set_date(client, first, days(0))
    await set_date(client, second, days(1))
    bodies = [n["body"] for n in await bell(client)]
    assert any("today" in b for b in bodies) and any("tomorrow" in b for b in bodies)


async def test_a_task_past_its_date_is_mentioned_calmly(client):
    task = (await tasks(client))[0]
    await set_date(client, task, days(-4))
    [note] = await bell(client)
    assert note["kind"] == "task_past" and "has passed its date" in note["title"]
    assert "no rush" not in note["title"].lower()
    text = (note["title"] + " " + note["body"]).lower()
    for harsh in ("overdue", "late", "urgent", "missed", "!"):
        assert harsh not in text


async def test_wording_follows_where_the_date_came_from(client):
    await client.put("/api/profile", json={"dateOfPassing": days(-60)})  # suggested dates, all past
    suggested = (await bell(client))
    assert suggested and all("suggested" in n["body"] for n in suggested if n["kind"] == "task_past")
    task = (await tasks(client))[0]
    await set_date(client, task, days(-2))
    mine = next(n for n in await bell(client) if task["id"] in n["key"])
    assert "You set" in mine["body"]


async def test_far_off_and_completed_tasks_are_left_out(client):
    first, second, third = (await tasks(client))[:3]
    await set_date(client, first, days(30))
    await set_date(client, second, days(2), completed=True)
    await set_date(client, third, days(8))  # just outside the week
    assert await bell(client) == []


async def test_past_tasks_come_before_upcoming_ones(client):
    first, second = (await tasks(client))[:2]
    await set_date(client, first, days(2))
    await set_date(client, second, days(-3))
    assert [n["kind"] for n in await bell(client)] == ["task_past", "task_soon"]


async def test_only_important_alerts_reach_the_bell(client, fake_ai):
    doc = await upload_with_alerts(client, fake_ai, [
        {"type": "expiring_soon", "description": "Policy lapses on Dec 1.", "urgency": "critical",
         "suggestedAction": "File the claim now."},
        {"type": "discrepancy", "description": "Two different addresses.", "urgency": "high",
         "suggestedAction": "Check which is right."},
        {"type": "missing_document", "description": "No beneficiary form.", "urgency": "medium",
         "suggestedAction": "Ask the insurer."},
        {"type": "missing_document", "description": "Minor note.", "urgency": "low", "suggestedAction": ""},
    ])
    notes = await bell(client)
    assert [n["title"] for n in notes] == ["Policy lapses on Dec 1.", "Two different addresses."]
    assert notes[0]["severity"] == "attention" and notes[1]["severity"] == "gentle"
    assert notes[0]["body"] == "File the claim now." and notes[0]["href"] == "/estate"
    assert notes[0]["key"] == f"alert:{doc['id']}:0"


async def test_critical_alerts_come_first(client, fake_ai):
    task = (await tasks(client))[0]
    await set_date(client, task, days(-1))
    await upload_with_alerts(client, fake_ai, [
        {"type": "expiring_soon", "description": "Critical thing.", "urgency": "critical", "suggestedAction": "x"},
        {"type": "discrepancy", "description": "High thing.", "urgency": "high", "suggestedAction": "y"},
    ])
    assert [n["kind"] for n in await bell(client)] == ["alert", "task_past", "alert"]


async def test_a_dismissed_alert_stays_out_of_the_bell(client, fake_ai):
    doc = await upload_with_alerts(client, fake_ai, [
        {"type": "expiring_soon", "description": "Policy lapses.", "urgency": "critical", "suggestedAction": "x"}])
    await client.patch(f"/api/estate/documents/{doc['id']}/anomalies/0", json={"dismissed": True})
    assert await bell(client) == []


async def test_dismissing_hides_a_notification_until_something_changes(client):
    task = (await tasks(client))[0]
    await set_date(client, task, days(3))
    [note] = await bell(client)

    assert (await client.post("/api/notifications/dismiss", json={"keys": [note["key"]]})).status_code == 200
    assert await bell(client) == []
    assert (await client.post("/api/notifications/dismiss", json={"keys": [note["key"]]})).status_code == 200  # twice is fine

    await set_date(client, task, days(2))  # the date moved, so it is worth mentioning again
    [again] = await bell(client)
    assert again["key"] != note["key"]


async def test_dismissing_several_at_once(client):
    first, second = (await tasks(client))[:2]
    await set_date(client, first, days(1))
    await set_date(client, second, days(2))
    keys = [n["key"] for n in await bell(client)]
    assert len(keys) == 2
    await client.post("/api/notifications/dismiss", json={"keys": keys})
    assert await bell(client) == []


async def test_dismiss_input_is_validated(client):
    assert (await client.post("/api/notifications/dismiss", json={"keys": []})).status_code == 422
    assert (await client.post("/api/notifications/dismiss", json={"keys": ["k"] * 51})).status_code == 422
    assert (await client.post("/api/notifications/dismiss", json={})).status_code == 422


async def test_each_user_sees_and_dismisses_only_their_own(client, current_user, fake_ai):
    task = (await tasks(client))[0]
    await set_date(client, task, days(2))
    [note] = await bell(client)

    current_user["id"] = "user_B"
    assert await bell(client) == []
    await client.post("/api/notifications/dismiss", json={"keys": [note["key"]]})  # B dismisses the same key

    current_user["id"] = "user_A"
    assert len(await bell(client)) == 1  # A is unaffected


async def test_the_browsers_date_is_used_when_believable_and_ignored_when_not(client):
    task = (await tasks(client))[0]
    await set_date(client, task, days(1))
    assert (await bell(client))[0]["kind"] == "task_soon"
    # The user's timezone may be a day ahead: "tomorrow" is already today for them
    assert "today" in (await bell(client, today=days(1)))[0]["body"]
    # A date far from the server's is ignored, so the server's date is used instead
    assert (await bell(client, today=days(60)))[0]["kind"] == "task_soon"
    assert (await client.get("/api/notifications", params={"today": "garbage"})).status_code == 422
