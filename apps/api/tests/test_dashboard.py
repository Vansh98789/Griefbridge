from datetime import date, timedelta

from tests.helpers import DOCX_MIME, JPEG, make_docx

TODAY = date.today()


def days(n):
    return (TODAY + timedelta(days=n)).isoformat()


async def summary(client, **params):
    response = await client.get("/api/dashboard/summary", params=params)
    assert response.status_code == 200
    return response.json()


async def tasks(client):
    return (await client.get("/api/estate/tasks")).json()["tasks"]


async def test_a_brand_new_user_sees_their_starting_checklist(client):
    data = await summary(client)  # no visit to the tasks page first
    assert data["documents"] == 0 and data["memories"] == 0
    assert data["tasks"] == {"total": 8, "completed": 0, "overdue": 0, "dueSoon": 0}
    assert len(data["nextUp"]) == 3
    assert data["alerts"] == {"count": 0, "top": []}


async def test_counts_and_progress_follow_what_the_user_does(client, fake_ai):
    await client.post("/api/estate/upload", files={"file": ("a.docx", make_docx(["x"]), DOCX_MIME)})
    await client.post("/api/vault/upload", files={"file": ("a.jpg", JPEG, "image/jpeg")})
    all_tasks = await tasks(client)
    await client.patch(f"/api/estate/tasks/{all_tasks[0]['id']}", json={"completed": True})
    await client.patch(f"/api/estate/tasks/{all_tasks[1]['id']}", json={"completed": True})

    data = await summary(client)
    assert data["documents"] == 1 and data["memories"] == 1
    assert data["tasks"]["total"] == 9 and data["tasks"]["completed"] == 2


async def test_overdue_and_due_soon_counts_ignore_completed_tasks(client):
    a, b, c, d, e = (await tasks(client))[:5]
    for task, due in ((a, -3), (b, 0), (c, 7), (d, 8), (e, -1)):
        await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": days(due)})
    await client.patch(f"/api/estate/tasks/{e['id']}", json={"completed": True})  # done, so not overdue

    data = (await summary(client))["tasks"]
    assert data["overdue"] == 1  # a
    assert data["dueSoon"] == 2  # b (today) and c (day 7); d is a day too far


async def test_next_up_is_dated_tasks_first_then_priority(client):
    all_tasks = await tasks(client)
    by_title = {t["title"]: t for t in all_tasks}
    later = by_title["Notify credit bureaus"]
    sooner = by_title["Cancel or transfer subscriptions"]
    await client.patch(f"/api/estate/tasks/{later['id']}", json={"dueDate": days(10)})
    await client.patch(f"/api/estate/tasks/{sooner['id']}", json={"dueDate": days(2)})

    titles = [t["title"] for t in (await summary(client))["nextUp"]]
    assert titles[:2] == ["Cancel or transfer subscriptions", "Notify credit bureaus"]
    # the third has no date, so it is the highest-priority undated task (a critical one)
    third = next(t for t in all_tasks if t["title"] == titles[2])
    assert third["priority"] == "critical" and third["dueDate"] is None


async def test_next_up_skips_completed_tasks(client):
    first = (await tasks(client))[0]
    await client.patch(f"/api/estate/tasks/{first['id']}", json={"dueDate": days(1), "completed": True})
    assert first["id"] not in [t["id"] for t in (await summary(client))["nextUp"]]


async def test_alerts_are_counted_sorted_and_respect_dismissal(client, fake_ai):
    fake_ai["state"]["extraction"]["anomalies"] = [
        {"type": "discrepancy", "description": "Medium one.", "urgency": "medium", "suggestedAction": "a"},
        {"type": "expiring_soon", "description": "Critical one.", "urgency": "critical", "suggestedAction": "b"},
        {"type": "discrepancy", "description": "High one.", "urgency": "high", "suggestedAction": "c"},
    ]
    upload = await client.post("/api/estate/upload", files={"file": ("a.docx", make_docx(["x"]), DOCX_MIME)})
    doc_id = upload.json()["document"]["id"]

    alerts = (await summary(client))["alerts"]
    assert alerts["count"] == 3
    assert [a["description"] for a in alerts["top"]] == ["Critical one.", "High one."]

    await client.patch(f"/api/estate/documents/{doc_id}/anomalies/1", json={"dismissed": True})  # the critical one
    alerts = (await summary(client))["alerts"]
    assert alerts["count"] == 2 and alerts["top"][0]["description"] == "High one."


async def test_deleting_a_document_removes_its_numbers(client, fake_ai):
    doc_id = (await client.post(
        "/api/estate/upload", files={"file": ("a.docx", make_docx(["x"]), DOCX_MIME)})).json()["document"]["id"]
    assert (await summary(client))["documents"] == 1
    await client.delete(f"/api/estate/documents/{doc_id}")
    data = await summary(client)
    assert data["documents"] == 0 and data["tasks"]["total"] == 8 and data["alerts"]["count"] == 0


async def test_each_user_sees_only_their_own_numbers(client, fake_ai, current_user):
    await client.post("/api/estate/upload", files={"file": ("a.docx", make_docx(["x"]), DOCX_MIME)})
    current_user["id"] = "user_B"
    data = await summary(client)
    assert data["documents"] == 0 and data["alerts"]["count"] == 0 and data["tasks"]["total"] == 8


async def test_a_bad_date_is_rejected(client):
    assert (await client.get("/api/dashboard/summary", params={"today": "garbage"})).status_code == 422
