from datetime import date, timedelta

import pytest

from app.services.deadlines import TIMELINE_DAYS, suggested_due_date
from app.services.extraction_schema import normalize_action_item, normalize_extracted_data, parse_iso_date
from tests.helpers import DOCX_MIME, make_docx

PASSED = date(2026, 10, 2)


async def put_profile(client, passed=PASSED):
    body = {"dateOfPassing": passed.isoformat()} if passed else {}
    response = await client.put("/api/profile", json=body)
    assert response.status_code == 200


async def tasks(client):
    return (await client.get("/api/estate/tasks")).json()["tasks"]


def default_tasks(all_tasks):
    return [t for t in all_tasks if t["sourceDocumentId"] is None]


# ---------- the rules ----------
def test_suggested_dates_follow_the_timeline_buckets():
    for bucket, days in TIMELINE_DAYS.items():
        assert suggested_due_date(PASSED, bucket) == PASSED + timedelta(days=days)
    assert TIMELINE_DAYS["week1"] == 7 and TIMELINE_DAYS["year1"] == 365


def test_no_suggestion_without_a_date_or_with_an_unknown_bucket():
    assert suggested_due_date(None, "week1") is None
    assert suggested_due_date(PASSED, "someday") is None


@pytest.mark.parametrize(
    "value, expected",
    [("2026-12-15", date(2026, 12, 15)), ("2026-12-15T10:30:00Z", date(2026, 12, 15)),
     ("  2026-12-15 ", date(2026, 12, 15)), ("tomorrow", None), ("2026-13-45", None),
     ("1850-01-01", None), ("2200-01-01", None), (None, None), (20261215, None)],
)
def test_parse_iso_date(value, expected):
    assert parse_iso_date(value) == expected


def test_only_a_stated_valid_date_counts_as_a_document_date():
    stated = normalize_action_item({"title": "File claim", "dueDate": "2027-03-01"})
    assert stated["due_date"].date() == date(2027, 3, 1) and stated["due_source"] == "document"
    for bad in ("soon", "", None, "2027-02-30"):
        fields = normalize_action_item({"title": "File claim", "dueDate": bad})
        assert fields["due_date"] is None and fields["due_source"] is None
    cleaned = normalize_extracted_data({"actionItems": [{"title": "x", "dueDate": "2027-03-01"}]})
    assert cleaned["actionItems"][0]["dueDate"] == "2027-03-01"


# ---------- default tasks ----------
async def test_without_a_date_of_passing_tasks_have_no_dates(client):
    for task in await tasks(client):
        assert task["dueDate"] is None and task["dueSource"] is None


async def test_default_tasks_get_suggested_dates_when_the_date_is_known(client):
    await put_profile(client)
    for task in default_tasks(await tasks(client)):
        expected = PASSED + timedelta(days=TIMELINE_DAYS[task["timeline"]])
        assert task["dueDate"] == expected.isoformat() and task["dueSource"] == "suggested"


async def test_tasks_made_before_the_date_was_known_get_dates_later(client):
    first = await tasks(client)  # tasks exist, no dates
    assert all(t["dueDate"] is None for t in first)
    await put_profile(client)  # saving the profile fills them in
    assert all(t["dueDate"] for t in await tasks(client))


async def test_changing_the_date_moves_suggested_dates(client):
    await put_profile(client)
    await tasks(client)
    await put_profile(client, passed=PASSED + timedelta(days=10))
    for task in await tasks(client):
        assert task["dueDate"] == (PASSED + timedelta(days=10 + TIMELINE_DAYS[task["timeline"]])).isoformat()


async def test_clearing_the_date_clears_suggested_dates_only(client):
    await put_profile(client)
    first = (await tasks(client))[0]
    await client.patch(f"/api/estate/tasks/{first['id']}", json={"dueDate": "2027-01-15"})
    await put_profile(client, passed=None)
    after = {t["id"]: t for t in await tasks(client)}
    assert after[first["id"]]["dueDate"] == "2027-01-15"  # the user's own date stays
    assert all(t["dueDate"] is None for tid, t in after.items() if tid != first["id"])


# ---------- editing a date ----------
async def test_user_can_set_a_date_and_it_survives_a_profile_change(client):
    await put_profile(client)
    task = (await tasks(client))[0]
    response = await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": "2027-01-15"})
    assert response.status_code == 200
    assert response.json()["task"]["dueDate"] == "2027-01-15"
    assert response.json()["task"]["dueSource"] == "manual"

    await put_profile(client, passed=PASSED + timedelta(days=30))
    kept = next(t for t in await tasks(client) if t["id"] == task["id"])
    assert kept["dueDate"] == "2027-01-15" and kept["dueSource"] == "manual"


async def test_null_resets_a_date_to_the_suggestion(client):
    await put_profile(client)
    task = (await tasks(client))[0]
    await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": "2027-01-15"})
    reset = (await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": None})).json()["task"]
    assert reset["dueDate"] == task["dueDate"] and reset["dueSource"] == "suggested"


async def test_reset_without_a_date_of_passing_leaves_no_date(client):
    task = (await tasks(client))[0]
    await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": "2027-01-15"})
    reset = (await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": None})).json()["task"]
    assert reset["dueDate"] is None and reset["dueSource"] is None


async def test_completed_and_date_can_change_together_and_separately(client):
    task = (await tasks(client))[0]
    body = (await client.patch(
        f"/api/estate/tasks/{task['id']}", json={"completed": True, "dueDate": "2027-01-15"})).json()["task"]
    assert body["completed"] is True and body["dueDate"] == "2027-01-15"
    only_date = (await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": "2027-02-01"})).json()["task"]
    assert only_date["completed"] is True  # untouched


@pytest.mark.parametrize(
    "body, status",
    [({}, 400), ({"completed": None}, 400), ({"completed": "yes"}, 422),
     ({"dueDate": "2101-01-01"}, 422), ({"dueDate": "1800-01-01"}, 422), ({"dueDate": "not a date"}, 422)],
)
async def test_bad_updates_are_rejected(client, body, status):
    task = (await tasks(client))[0]
    assert (await client.patch(f"/api/estate/tasks/{task['id']}", json=body)).status_code == status


async def test_users_cannot_change_each_others_dates(client, current_user):
    task = (await tasks(client))[0]
    current_user["id"] = "user_B"
    response = await client.patch(f"/api/estate/tasks/{task['id']}", json={"dueDate": "2027-01-15"})
    assert response.status_code == 404


# ---------- tasks from documents ----------
async def test_a_date_stated_in_a_document_beats_the_suggestion_and_is_never_overwritten(client, fake_ai):
    await put_profile(client)
    fake_ai["state"]["extraction"]["actionItems"] = [
        {"title": "File the claim", "category": "insurance", "priority": "critical",
         "timeline": "week1", "dueDate": "2027-03-01"},
        {"title": "Call the agent", "category": "insurance", "priority": "high",
         "timeline": "month1", "dueDate": "next Friday"},  # not a real date: ignored
    ]
    upload = await client.post(
        "/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy text"]), DOCX_MIME)})
    created = {t["title"]: t for t in upload.json()["tasks"]}
    assert created["File the claim"]["dueDate"] == "2027-03-01"
    assert created["File the claim"]["dueSource"] == "document"
    assert created["Call the agent"]["dueSource"] == "suggested"
    assert created["Call the agent"]["dueDate"] == (PASSED + timedelta(days=30)).isoformat()

    await put_profile(client, passed=PASSED + timedelta(days=20))
    after = {t["title"]: t for t in await tasks(client)}
    assert after["File the claim"]["dueDate"] == "2027-03-01"
    assert after["Call the agent"]["dueDate"] == (PASSED + timedelta(days=50)).isoformat()


async def test_document_tasks_have_no_date_when_nothing_is_known(client, fake_ai):
    upload = await client.post(
        "/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy text"]), DOCX_MIME)})
    assert upload.json()["tasks"][0]["dueDate"] is None
