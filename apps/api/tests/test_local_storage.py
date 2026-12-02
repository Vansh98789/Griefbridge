"""Originals kept on local disk when R2 isn't set up, and the signed links that serve them."""
import time
from urllib.parse import parse_qs, urlparse

import pytest

from app.core.config import settings
from app.services import storage_service
from tests.helpers import JPEG, MP3


@pytest.fixture
def local_store(monkeypatch, tmp_path):
    """Local storage on, in a temp folder, with R2 off."""
    for name in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"):
        monkeypatch.setattr(settings, name, None)
    monkeypatch.setattr(settings, "LOCAL_STORAGE_ENABLED", True)
    monkeypatch.setattr(settings, "LOCAL_STORAGE_DIR", str(tmp_path))
    monkeypatch.setattr(settings, "API_PUBLIC_URL", "http://test")
    monkeypatch.setattr(settings, "FILE_LINK_SECRET", "test-secret")
    return tmp_path


async def upload_photo(client):
    response = await client.post("/api/vault/upload", files={"file": ("lake.jpg", JPEG, "image/jpeg")})
    assert response.status_code == 200
    return response.json()["memory"]


def link_parts(url):
    parsed = urlparse(url)
    query = {k: v[0] for k, v in parse_qs(parsed.query).items()}
    return parsed.path, query


# ---------- which store ----------
def test_r2_wins_when_it_is_set_up(monkeypatch):
    monkeypatch.setattr(settings, "LOCAL_STORAGE_ENABLED", True)
    for name, value in (("R2_ACCOUNT_ID", "a"), ("R2_ACCESS_KEY_ID", "b"), ("R2_SECRET_ACCESS_KEY", "c")):
        monkeypatch.setattr(settings, name, value)
    assert storage_service.backend() == "r2"


def test_local_disk_is_used_without_r2(local_store):
    assert storage_service.backend() == "local" and storage_service.is_configured()


def test_nothing_is_kept_when_both_are_off(local_store, monkeypatch):
    monkeypatch.setattr(settings, "LOCAL_STORAGE_ENABLED", False)
    assert storage_service.backend() is None and not storage_service.is_configured()


# ---------- the whole flow ----------
async def test_an_uploaded_photo_is_kept_and_can_be_viewed(client, fake_ai, local_store):
    memory = await upload_photo(client)
    assert memory["fileUrl"], "a link to the photo is returned"
    path, query = link_parts(memory["fileUrl"])
    assert path.startswith("/api/files/") and set(query) == {"expires", "sig"}

    response = await client.get(path, params=query)
    assert response.status_code == 200
    assert response.content == JPEG
    assert response.headers["content-type"] == "image/jpeg"
    assert response.headers["cache-control"] == "private, max-age=3600"
    assert response.headers["x-content-type-options"] == "nosniff"


async def test_the_list_returns_working_links_too(client, fake_ai, local_store):
    await upload_photo(client)
    [memory] = (await client.get("/api/vault/memories")).json()["memories"]
    path, query = link_parts(memory["fileUrl"])
    assert (await client.get(path, params=query)).status_code == 200


async def test_a_voice_memo_is_served_as_audio(client, fake_ai, local_store):
    response = await client.post("/api/vault/upload", files={"file": ("memo.mp3", MP3, "audio/mpeg")})
    path, query = link_parts(response.json()["memory"]["fileUrl"])
    served = await client.get(path, params=query)
    assert served.status_code == 200 and served.headers["content-type"] == "audio/mpeg"


async def test_the_file_is_saved_under_the_users_folder(client, fake_ai, local_store, current_user):
    memory = await upload_photo(client)
    saved = list(local_store.rglob("*.jpg"))
    assert len(saved) == 1 and saved[0].parent.name == "memories" and saved[0].parent.parent.name == current_user["id"]
    assert saved[0].stem == memory["id"]
    assert not list(local_store.rglob("*.part")), "no half-written files are left behind"


async def test_deleting_a_memory_deletes_the_file(client, fake_ai, local_store):
    memory = await upload_photo(client)
    assert (await client.delete(f"/api/vault/memories/{memory['id']}")).status_code == 200
    assert list(local_store.rglob("*.jpg")) == []


async def test_removing_everything_deletes_the_files(client, fake_ai, local_store):
    await upload_photo(client)
    response = await client.post("/api/account/delete", json={"confirm": "DELETE"})
    assert response.status_code == 200 and response.json()["removed"]["files"] == 1
    assert list(local_store.rglob("*.jpg")) == []


# ---------- links can't be forged, reused late or pointed elsewhere ----------
async def test_a_tampered_or_missing_signature_is_refused(client, fake_ai, local_store):
    path, query = link_parts((await upload_photo(client))["fileUrl"])
    for bad in ({**query, "sig": "0" * 64}, {**query, "sig": ""}, {"expires": query["expires"]}):
        assert (await client.get(path, params=bad)).status_code in (404, 422)


async def test_a_signature_for_one_file_does_not_open_another(client, fake_ai, local_store):
    first_path, first_query = link_parts((await upload_photo(client))["fileUrl"])
    second_path, _ = link_parts((await upload_photo(client))["fileUrl"])
    assert first_path != second_path
    assert (await client.get(second_path, params=first_query)).status_code == 404


async def test_a_longer_expiry_with_the_old_signature_is_refused(client, fake_ai, local_store):
    path, query = link_parts((await upload_photo(client))["fileUrl"])
    stretched = {**query, "expires": str(int(query["expires"]) + 86400)}
    assert (await client.get(path, params=stretched)).status_code == 404


def test_an_expired_link_is_refused(local_store):
    key = "user_A/memories/x.jpg"
    expires = int(time.time()) - 1
    signature = storage_service._signature(key, expires)
    assert storage_service.verify_link(key, str(expires), signature) is False
    future = int(time.time()) + 60
    assert storage_service.verify_link(key, str(future), storage_service._signature(key, future)) is True
    assert storage_service.verify_link(key, "soon", signature) is False


@pytest.mark.parametrize("key", ["../secret.txt", "user_A/../../secret.txt", "/etc/passwd", "\\windows\\win.ini", "", "a\x00b"])
def test_keys_cannot_leave_the_storage_folder(local_store, key):
    assert storage_service.local_path(key) is None


async def test_files_outside_the_folder_cannot_be_served_even_with_a_valid_signature(client, local_store):
    outside = local_store.parent / "outside.txt"
    outside.write_text("private")
    key = "../outside.txt"
    expires = int(time.time()) + 60
    response = await client.get(
        f"/api/files/{key}", params={"expires": expires, "sig": storage_service._signature(key, expires)}
    )
    assert response.status_code == 404


async def test_links_are_refused_when_local_storage_is_off(client, fake_ai, local_store, monkeypatch):
    path, query = link_parts((await upload_photo(client))["fileUrl"])
    monkeypatch.setattr(settings, "LOCAL_STORAGE_ENABLED", False)
    assert (await client.get(path, params=query)).status_code == 404


async def test_no_link_is_given_for_a_file_that_is_gone(client, fake_ai, local_store):
    memory = await upload_photo(client)
    for saved in local_store.rglob("*.jpg"):
        saved.unlink()
    [listed] = (await client.get("/api/vault/memories")).json()["memories"]
    assert listed["id"] == memory["id"] and listed["fileUrl"] is None
