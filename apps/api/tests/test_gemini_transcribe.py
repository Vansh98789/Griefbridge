"""gemini_transcribe, with the Gemini SDK replaced so no key or network is needed."""
from types import SimpleNamespace

import pytest
from google.genai import types

from app.services import gemini_client


class FakeFiles:
    def __init__(self, states, fail_delete=False):
        self.states = list(states)  # what each upload/get call reports
        self.uploaded = []
        self.deleted = []
        self.fail_delete = fail_delete

    def _file(self):
        return SimpleNamespace(
            name="files/abc", uri="https://example/files/abc", mime_type="video/quicktime", state=self.states.pop(0)
        )

    async def upload(self, *, file, config):
        self.uploaded.append((file, config.mime_type))
        return self._file()

    async def get(self, *, name):
        return self._file()

    async def delete(self, *, name):
        if self.fail_delete:
            raise RuntimeError("delete failed")
        self.deleted.append(name)


@pytest.fixture
def gemini(monkeypatch):
    def install(states, text="hello there", fail_delete=False):
        files = FakeFiles(states, fail_delete)
        monkeypatch.setattr(gemini_client, "_get_client", lambda: SimpleNamespace(aio=SimpleNamespace(files=files)))
        prompts = []

        async def fake_generate(contents, **kwargs):
            prompts.append(contents)
            return text

        monkeypatch.setattr(gemini_client, "gemini_generate", fake_generate)
        monkeypatch.setattr(gemini_client, "FILE_POLL_SECONDS", 0)
        return files, prompts

    return install


async def test_a_mov_is_uploaded_read_and_deleted(gemini):
    files, prompts = gemini([types.FileState.ACTIVE], text="  we went sailing  ")
    assert await gemini_client.gemini_transcribe("clip.mov", ".MOV") == "we went sailing"
    assert files.uploaded == [("clip.mov", "video/quicktime")]
    assert files.deleted == ["files/abc"]
    part, prompt = prompts[0]
    assert part.file_data.file_uri == "https://example/files/abc"
    assert "word for word" in prompt


async def test_it_waits_while_the_video_is_being_prepared(gemini):
    files, _ = gemini([types.FileState.PROCESSING, types.FileState.PROCESSING, types.FileState.ACTIVE])
    assert await gemini_client.gemini_transcribe("clip.mov", ".mov") == "hello there"
    assert files.deleted == ["files/abc"]


async def test_a_file_gemini_cannot_read_raises_and_is_still_deleted(gemini):
    files, _ = gemini([types.FileState.FAILED])
    with pytest.raises(RuntimeError):
        await gemini_client.gemini_transcribe("clip.mov", ".mov")
    assert files.deleted == ["files/abc"]


async def test_it_gives_up_after_waiting_too_long_and_still_deletes(gemini, monkeypatch):
    files, _ = gemini([types.FileState.PROCESSING] * 5)
    monkeypatch.setattr(gemini_client, "FILE_READY_TIMEOUT_SECONDS", 0)
    with pytest.raises(TimeoutError):
        await gemini_client.gemini_transcribe("clip.mov", ".mov")
    assert files.deleted == ["files/abc"]


async def test_a_failed_delete_does_not_lose_the_transcript(gemini):
    gemini([types.FileState.ACTIVE], text="kept", fail_delete=True)
    assert await gemini_client.gemini_transcribe("clip.mov", ".mov") == "kept"


async def test_unknown_types_are_refused_before_anything_is_uploaded(gemini):
    files, _ = gemini([types.FileState.ACTIVE])
    with pytest.raises(ValueError):
        await gemini_client.gemini_transcribe("notes.txt", ".txt")
    assert files.uploaded == []
