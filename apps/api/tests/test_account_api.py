import json
import re
from datetime import date

import pytest

from app.services import letter_service, storage_service
from tests.helpers import DOCX_MIME, JPEG, MP3, make_docx


@pytest.fixture
def letters(monkeypatch):
    async def fake_completion(prompt, **kwargs):
        return json.dumps({"subject": "Notice", "body": "Dear team,\n[YOUR NAME]", "factsUsed": []})

    monkeypatch.setattr(letter_service, "groq_json_completion", fake_completion)


async def fill_account(client, fake_ai, letters):
    """Gives the current user a profile, a document, memories, a draft and a dismissed notice."""
    await client.put("/api/profile", json={"lovedOneName": "Margaret", "relationship": "parent", "dateOfPassing": "2026-10-02"})
    await client.post("/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy"]), DOCX_MIME)})
    await client.post("/api/vault/upload", files={"file": ("lake.jpg", JPEG, "image/jpeg")}, params={"caption": "At the lake"})
    await client.post("/api/vault/upload", files={"file": ("memo.mp3", MP3, "audio/mpeg")})
    tasks = (await client.get("/api/estate/tasks")).json()["tasks"]
    target = next(t for t in tasks if t["title"] == "Notify credit bureaus")
    await client.post(f"/api/estate/tasks/{target['id']}/draft/generate", json={})
    await client.post("/api/notifications/dismiss", json={"keys": ["task:abc:2026-12-01"]})


async def export(client):
    response = await client.get("/api/account/export")
    assert response.status_code == 200
    return response


# ---------- export ----------
async def test_exporting_an_empty_account_gives_an_empty_but_valid_file(client):
    data = (await export(client)).json()
    assert data["format"] == "griefbridge-export-v1" and data["exportedAt"]
    assert data["profile"] is None and data["conversations"] == []
    assert data["documents"] == [] and data["tasks"] == [] and data["drafts"] == [] and data["memories"] == []


async def test_the_export_is_a_download_that_nothing_may_cache(client):
    response = await export(client)
    disposition = response.headers["content-disposition"]
    assert disposition.startswith("attachment;")
    assert re.search(rf'filename="griefbridge-export-{date.today().isoformat()}\.json"', disposition)
    assert response.headers["cache-control"] == "no-store"


async def test_the_export_holds_everything_the_user_saved(client, fake_ai, letters):
    await fill_account(client, fake_ai, letters)
    data = (await export(client)).json()

    assert data["profile"] == {"lovedOneName": "Margaret", "relationship": "parent", "dateOfPassing": "2026-10-02"}
    [document] = data["documents"]
    assert document["fileName"] == "policy.docx" and document["documentType"] == "insurance_policy"
    assert document["extractedData"]["summary"] and document["textExcerpt"]
    assert len(data["tasks"]) == 9  # the 8 default tasks and 1 from the document
    assert {t["title"] for t in data["tasks"]} >= {"Notify credit bureaus", "File the life insurance claim"}
    [draft] = data["drafts"]
    assert draft["taskTitle"] == "Notify credit bureaus" and draft["subject"] == "Notice" and "[YOUR NAME]" in draft["body"]
    assert {m["note"] for m in data["memories"]} == {"At the lake", "memo.mp3"}
    assert "Links to your original files" in data["note"]


async def test_the_export_leaves_out_internal_details(client, fake_ai, letters):
    await fill_account(client, fake_ai, letters)
    text = (await export(client)).text
    for internal in ("embedding", "user_id", "userId", "user_A", "file_url", "source_document_id"):
        assert internal not in text


async def test_the_export_has_working_links_to_the_original_files_when_storage_is_on(client, fake_ai, letters, stored_files):
    await fill_account(client, fake_ai, letters)
    data = (await export(client)).json()
    assert "X-Amz-Signature" in data["documents"][0]["fileLink"]
    assert all("X-Amz-Signature" in m["fileLink"] for m in data["memories"])


async def test_without_storage_the_export_has_no_file_links(client, fake_ai, letters):
    await fill_account(client, fake_ai, letters)
    data = (await export(client)).json()
    assert data["documents"][0]["fileLink"] is None and all(m["fileLink"] is None for m in data["memories"])


async def test_the_export_never_includes_another_users_data(client, fake_ai, letters, current_user):
    await fill_account(client, fake_ai, letters)
    current_user["id"] = "user_B"
    data = (await export(client)).json()
    assert data["profile"] is None and data["conversations"] == [] and data["documents"] == [] and data["memories"] == [] and data["drafts"] == []


# ---------- delete everything ----------
@pytest.mark.parametrize("body, status", [({}, 422), ({"confirm": "delete"}, 400), ({"confirm": "yes"}, 400),
                                          ({"confirm": ""}, 400), ({"confirm": " DELETE"}, 400), ({"confirm": True}, 422)])
async def test_nothing_is_deleted_without_the_exact_confirmation(client, fake_ai, letters, body, status):
    await fill_account(client, fake_ai, letters)
    assert (await client.post("/api/account/delete", json=body)).status_code == status
    data = (await export(client)).json()
    assert data["profile"] and data["documents"] and data["memories"] and data["drafts"]


async def test_deleting_removes_everything_including_the_stored_files(client, fake_ai, letters, stored_files):
    await fill_account(client, fake_ai, letters)
    assert len(stored_files) == 3  # a document and two memories

    response = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert response.status_code == 200
    assert response.json() == {"success": True, "removed": {
        "drafts": 1, "tasks": 9, "documents": 1, "memories": 2, "profile": 1, "conversations": 0, "dismissedNotifications": 1, "files": 3}}

    assert stored_files == {}
    assert (await client.get("/api/profile")).json() == {"profile": None}
    assert (await client.get("/api/estate/documents")).json()["documents"] == []
    assert (await client.get("/api/vault/memories")).json()["memories"] == []
    data = (await export(client)).json()
    assert data["documents"] == [] and data["memories"] == [] and data["drafts"] == []


async def test_after_deleting_a_fresh_start_is_possible(client, fake_ai, letters):
    await fill_account(client, fake_ai, letters)
    await client.post("/api/account/delete", json={"confirm": "DELETE"})
    tasks = (await client.get("/api/estate/tasks")).json()["tasks"]
    assert len(tasks) == 8 and all(t["dueDate"] is None for t in tasks)  # a clean default checklist


async def test_deleting_an_empty_account_and_deleting_twice_are_both_fine(client):
    first = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    second = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert first.status_code == second.status_code == 200
    assert second.json()["removed"] == {"drafts": 0, "tasks": 0, "documents": 0, "memories": 0,
                                        "profile": 0, "conversations": 0, "dismissedNotifications": 0, "files": 0}


async def test_deleting_one_account_leaves_everyone_elses_untouched(client, fake_ai, letters, current_user):
    await fill_account(client, fake_ai, letters)
    current_user["id"] = "user_B"
    await client.put("/api/profile", json={"lovedOneName": "Thomas"})
    await client.post("/api/vault/upload", files={"file": ("b.jpg", JPEG, "image/jpeg")})

    await client.post("/api/account/delete", json={"confirm": "DELETE"})  # B deletes theirs
    current_user["id"] = "user_A"
    data = (await export(client)).json()
    assert data["profile"]["lovedOneName"] == "Margaret" and len(data["documents"]) == 1 and len(data["memories"]) == 2


async def test_if_a_file_cannot_be_removed_nothing_is_deleted_and_trying_again_works(client, fake_ai, letters, stored_files, monkeypatch):
    await fill_account(client, fake_ai, letters)
    working_delete = storage_service.delete_object

    async def failing_delete(key):
        raise RuntimeError("storage is down: secret-details")

    monkeypatch.setattr(storage_service, "delete_object", failing_delete)
    response = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert response.status_code == 502
    assert "nothing has been deleted" in response.json()["detail"] and "secret-details" not in response.text
    data = (await export(client)).json()
    assert data["profile"] and len(data["documents"]) == 1 and len(data["memories"]) == 2 and len(stored_files) == 3

    monkeypatch.setattr(storage_service, "delete_object", working_delete)
    retry = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert retry.status_code == 200 and stored_files == {}
