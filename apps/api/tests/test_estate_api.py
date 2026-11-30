from tests.helpers import DOCX_MIME, JPEG, make_docx

WILL = make_docx(["Last Will and Testament", "I leave my house to Anna Smith and my savings to my sister."])


async def upload_will(client, name="will.docx"):
    return await client.post("/api/estate/upload", files={"file": (name, WILL, DOCX_MIME)})


async def test_first_task_load_creates_the_eight_defaults_once(client):
    first = (await client.get("/api/estate/tasks")).json()["tasks"]
    second = (await client.get("/api/estate/tasks")).json()["tasks"]
    assert len(first) == 8 and len(second) == 8
    assert not any("deceased's" in t["title"] for t in first)


async def test_upload_saves_document_and_clean_tasks(client, fake_ai):
    fake_ai["state"]["extraction"]["actionItems"] += [
        {"title": "Odd values", "category": "NOPE", "priority": "URGENT", "timeline": "someday"},
        {"title": "   "},
        "not a dict",
    ]
    response = await upload_will(client)
    body = response.json()
    assert response.status_code == 200
    assert body["document"]["fileType"] == "insurance_policy"
    assert "Anna Smith" in fake_ai["calls"]["groq_prompts"][0]  # the document text reached the AI

    titles = [t["title"] for t in body["tasks"]]
    assert titles == ["File the life insurance claim", "Odd values"]
    odd = body["tasks"][1]
    assert (odd["category"], odd["priority"], odd["timeline"]) == ("personal", "medium", "month1")
    assert body["tasks"][0]["sourceDocumentId"] == body["document"]["id"]

    tasks = (await client.get("/api/estate/tasks")).json()["tasks"]
    assert len(tasks) == 8 + 2


async def test_saved_documents_load_back(client, fake_ai):
    await upload_will(client)
    documents = (await client.get("/api/estate/documents")).json()["documents"]
    assert len(documents) == 1
    assert documents[0]["extractedData"]["anomalies"][0]["dismissed"] is False


async def test_toggle_persists_and_input_is_validated(client, fake_ai):
    task_id = (await client.get("/api/estate/tasks")).json()["tasks"][0]["id"]
    assert (await client.patch(f"/api/estate/tasks/{task_id}", json={"completed": True})).status_code == 200
    tasks = (await client.get("/api/estate/tasks")).json()["tasks"]
    assert next(t for t in tasks if t["id"] == task_id)["completed"] is True
    assert (await client.patch(f"/api/estate/tasks/{task_id}", json={"completed": "yes"})).status_code == 422
    assert (await client.patch("/api/estate/tasks/not-a-uuid", json={"completed": True})).status_code == 400


async def test_users_cannot_see_or_change_each_others_data(client, fake_ai, current_user):
    await upload_will(client)
    task_id = (await client.get("/api/estate/tasks")).json()["tasks"][0]["id"]
    doc_id = (await client.get("/api/estate/documents")).json()["documents"][0]["id"]

    current_user["id"] = "user_B"
    assert (await client.get("/api/estate/documents")).json()["documents"] == []
    assert len((await client.get("/api/estate/tasks")).json()["tasks"]) == 8  # their own defaults
    assert (await client.patch(f"/api/estate/tasks/{task_id}", json={"completed": True})).status_code == 404
    assert (await client.delete(f"/api/estate/documents/{doc_id}")).status_code == 404
    patch = await client.patch(f"/api/estate/documents/{doc_id}/anomalies/0", json={"dismissed": True})
    assert patch.status_code == 404


async def test_anomaly_dismissal_is_saved(client, fake_ai):
    doc_id = (await upload_will(client)).json()["document"]["id"]
    response = await client.patch(f"/api/estate/documents/{doc_id}/anomalies/0", json={"dismissed": True})
    assert response.status_code == 200
    anomalies = (await client.get("/api/estate/documents")).json()["documents"][0]["extractedData"]["anomalies"]
    assert anomalies[0]["dismissed"] is True
    assert (await client.patch(f"/api/estate/documents/{doc_id}/anomalies/5", json={"dismissed": True})).status_code == 404
    assert (await client.patch("/api/estate/documents/nope/anomalies/0", json={"dismissed": True})).status_code == 400


async def test_deleting_a_document_removes_its_tasks_and_stored_file(client, fake_ai, stored_files):
    doc_id = (await upload_will(client)).json()["document"]["id"]
    assert any(key.startswith("user_A/documents/") for key in stored_files)
    assert len((await client.get("/api/estate/tasks")).json()["tasks"]) == 9

    assert (await client.delete(f"/api/estate/documents/{doc_id}")).status_code == 200
    assert (await client.get("/api/estate/documents")).json()["documents"] == []
    assert len((await client.get("/api/estate/tasks")).json()["tasks"]) == 8  # defaults remain
    assert stored_files == {}


async def test_signed_link_is_returned_when_storage_is_on(client, fake_ai, stored_files):
    document = (await upload_will(client)).json()["document"]
    assert "X-Amz-Signature" in document["fileUrl"]
    assert "acct123.r2.cloudflarestorage.com" in document["fileUrl"]


async def test_bad_uploads_are_rejected_without_saving_anything(client, fake_ai):
    unreadable = await client.post("/api/estate/upload", files={"file": ("broken.docx", b"PK\x03\x04nope", DOCX_MIME)})
    assert unreadable.status_code == 400 and "Word document" in unreadable.json()["detail"]

    legacy = await client.post("/api/estate/upload", files={"file": ("old.doc", b"x", "application/msword")})
    assert legacy.status_code == 400 and ".docx" in legacy.json()["detail"]

    disguised = await client.post("/api/estate/upload", files={"file": ("photo.jpg", b"MZ\x90 executable", "image/jpeg")})
    assert disguised.status_code == 400 and "valid .jpg" in disguised.json()["detail"]

    assert (await client.get("/api/estate/documents")).json()["documents"] == []


async def test_oversize_files_are_rejected(client, fake_ai, monkeypatch):
    from app.routers import estate
    monkeypatch.setattr(estate, "MAX_SIZE_BYTES", 5)
    response = await client.post("/api/estate/upload", files={"file": ("big.jpg", JPEG, "image/jpeg")})
    assert response.status_code == 400 and "too large" in response.json()["detail"]
