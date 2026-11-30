from tests.helpers import JPEG, MOV, MP3, MP4


async def upload(client, name, data, mime, caption=None):
    params = {"caption": caption} if caption is not None else {}
    return await client.post("/api/vault/upload", files={"file": (name, data, mime)}, params=params)


async def test_photo_gets_a_description_that_is_searchable(client, fake_ai):
    response = await upload(client, "lake.jpg", JPEG, "image/jpeg")
    memory = response.json()["memory"]
    assert response.status_code == 200
    assert memory["content"] == "A man fishing from a small boat at sunrise."
    assert fake_ai["calls"]["describe"] == [".jpg"]
    # the embedding is built from the description, not the file name
    text, task_type = fake_ai["calls"]["embed"][0]
    assert "fishing" in text and "lake.jpg" not in text and task_type == "RETRIEVAL_DOCUMENT"


async def test_photo_without_description_is_still_saved(client, fake_ai):
    fake_ai["state"]["photo_description"] = ""
    response = await upload(client, "blurry.jpg", JPEG, "image/jpeg")
    assert response.status_code == 200 and response.json()["memory"]["content"] is None


async def test_audio_and_mp4_go_to_groq_and_mov_goes_to_gemini(client, fake_ai):
    groq, gemini = fake_ai["calls"]["transcribe"], fake_ai["calls"]["gemini_transcribe"]
    audio = (await upload(client, "memo.mp3", MP3, "audio/mpeg")).json()
    video = (await upload(client, "clip.mp4", MP4, "video/mp4")).json()
    mov = (await upload(client, "clip.mov", MOV, "video/quicktime")).json()
    assert audio["memory"]["content"] == "we went fishing at the lake" and audio["notices"] == []
    assert video["memory"]["content"] == "we went fishing at the lake"
    assert len(groq) == 2 and groq[0].endswith(".mp3") and groq[1].endswith(".mp4")
    assert mov["memory"]["content"] == "we went sailing on the bay" and mov["notices"] == []
    assert gemini == [".mov"]


async def test_gemini_is_a_second_try_when_groq_fails(client, fake_ai):
    fake_ai["state"]["transcript"] = ""
    body = (await upload(client, "memo.mp3", MP3, "audio/mpeg")).json()
    assert body["memory"]["content"] == "we went sailing on the bay" and body["notices"] == []
    assert fake_ai["calls"]["gemini_transcribe"] == [".mp3"]


async def test_when_both_fail_the_memory_is_saved_with_a_notice(client, fake_ai):
    fake_ai["state"]["transcript"] = ""
    fake_ai["state"]["gemini_transcript"] = ""
    body = (await upload(client, "memo.mp3", MP3, "audio/mpeg")).json()
    assert body["memory"]["content"] is None
    assert "couldn't transcribe" in body["notices"][0]


async def test_large_audio_skips_groq_and_is_transcribed_by_gemini(client, fake_ai, monkeypatch):
    from app.routers import vault
    monkeypatch.setattr(vault, "GROQ_MAX_AUDIO_BYTES", 10)
    body = (await upload(client, "long.mp3", MP3, "audio/mpeg")).json()
    assert fake_ai["calls"]["transcribe"] == []
    assert fake_ai["calls"]["gemini_transcribe"] == [".mp3"]
    assert body["memory"]["content"] == "we went sailing on the bay" and body["notices"] == []


async def test_photos_are_never_sent_for_transcription(client, fake_ai):
    await upload(client, "lake.jpg", JPEG, "image/jpeg")
    assert fake_ai["calls"]["transcribe"] == [] and fake_ai["calls"]["gemini_transcribe"] == []

async def test_upload_validation(client, fake_ai, monkeypatch):
    from app.routers import vault
    assert (await upload(client, "run.exe", b"MZ", "application/octet-stream")).status_code == 400
    disguised = await upload(client, "photo.jpg", b"MZ\x90 executable", "image/jpeg")
    assert disguised.status_code == 400 and "valid .jpg" in disguised.json()["detail"]
    monkeypatch.setattr(vault, "MAX_SIZE_BYTES", 5)
    assert (await upload(client, "big.jpg", JPEG, "image/jpeg")).status_code == 400


async def test_search_ranks_by_meaning_and_uses_query_embedding(client, fake_ai):
    fake_ai["state"]["photo_description"] = "A lake."
    await upload(client, "a.jpg", JPEG, "image/jpeg", caption="cooking with grandma")
    await upload(client, "b.jpg", JPEG, "image/jpeg", caption="fishing at the lake")
    await upload(client, "c.mp3", MP3, "audio/mpeg", caption="music night")
    fake_ai["calls"]["embed"].clear()

    response = await client.post("/api/vault/search", json={"query": "tell me about cooking", "limit": 2})
    results = response.json()["memories"]
    assert response.status_code == 200 and len(results) == 2
    assert "cooking" in results[0]["caption"]
    assert fake_ai["calls"]["embed"][0][1] == "RETRIEVAL_QUERY"


async def test_search_input_is_validated(client, fake_ai):
    assert (await client.post("/api/vault/search", json={"query": ""})).status_code == 422
    assert (await client.post("/api/vault/search", json={"query": "x", "limit": 999})).status_code == 422


async def test_editing_a_caption_refreshes_the_search_index(client, fake_ai):
    memory = (await upload(client, "a.jpg", JPEG, "image/jpeg")).json()["memory"]
    fake_ai["calls"]["embed"].clear()

    response = await client.patch(f"/api/vault/memories/{memory['id']}", json={"caption": "Dad cooking dinner"})
    assert response.status_code == 200
    assert response.json()["memory"]["caption"] == "Dad cooking dinner"
    text, _ = fake_ai["calls"]["embed"][0]
    assert "Dad cooking dinner" in text and "fishing" in text  # caption plus the photo description
    saved = (await client.get("/api/vault/memories")).json()["memories"][0]
    assert saved["caption"] == "Dad cooking dinner"


async def test_deleting_a_memory_removes_the_row_and_stored_file(client, fake_ai, stored_files):
    memory = (await upload(client, "a.jpg", JPEG, "image/jpeg")).json()["memory"]
    assert any(k.startswith("user_A/memories/") for k in stored_files)
    assert "X-Amz-Signature" in memory["fileUrl"]

    assert (await client.delete(f"/api/vault/memories/{memory['id']}")).status_code == 200
    assert (await client.get("/api/vault/memories")).json()["memories"] == []
    assert stored_files == {}


async def test_users_cannot_touch_each_others_memories(client, fake_ai, current_user):
    memory = (await upload(client, "a.jpg", JPEG, "image/jpeg", caption="private")).json()["memory"]
    current_user["id"] = "user_B"
    assert (await client.get("/api/vault/memories")).json()["memories"] == []
    assert (await client.post("/api/vault/search", json={"query": "private"})).json()["memories"] == []
    assert (await client.delete(f"/api/vault/memories/{memory['id']}")).status_code == 404
    assert (await client.patch(f"/api/vault/memories/{memory['id']}", json={"caption": "x"})).status_code == 404
    assert (await client.delete("/api/vault/memories/not-a-uuid")).status_code == 400


async def test_no_signed_link_when_storage_is_off(client, fake_ai):
    memory = (await upload(client, "a.jpg", JPEG, "image/jpeg")).json()["memory"]
    assert memory["fileUrl"] is None
