"""json_completion uses Groq when it can, and Gemini when Groq is missing or fails."""
import json

import pytest

from app.core.config import settings
from app.services import json_completion as jc


@pytest.fixture
def services(monkeypatch):
    calls = {"groq": [], "gemini": []}
    state = {"groq_error": None}

    async def fake_groq(prompt, **kwargs):
        calls["groq"].append(kwargs)
        if state["groq_error"]:
            raise state["groq_error"]
        return '{"from": "groq"}'

    async def fake_gemini(prompt, **kwargs):
        calls["gemini"].append(kwargs)
        return '{"from": "gemini"}'

    monkeypatch.setattr(jc, "groq_json_completion", fake_groq)
    monkeypatch.setattr(jc, "gemini_generate", fake_gemini)
    return calls, state


async def test_groq_is_used_when_it_is_set_up(services, monkeypatch):
    calls, _ = services
    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test")
    assert await jc.json_completion("Return JSON", max_tokens=500, temperature=0.3) == '{"from": "groq"}'
    assert calls["groq"] == [{"max_tokens": 500, "temperature": 0.3}]
    assert calls["gemini"] == []


async def test_without_a_groq_key_gemini_answers_in_json_mode(services, monkeypatch):
    calls, _ = services
    monkeypatch.setattr(settings, "GROQ_API_KEY", "")
    assert await jc.json_completion("Return JSON", max_tokens=500, temperature=0.3) == '{"from": "gemini"}'
    assert calls["groq"] == []
    assert calls["gemini"] == [{"temperature": 0.3, "max_output_tokens": 500, "json_mode": True}]


async def test_when_groq_fails_gemini_answers(services, monkeypatch):
    calls, state = services
    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test")
    state["groq_error"] = RuntimeError("Groq is not responding after 3 tries")
    assert await jc.json_completion("Return JSON") == '{"from": "gemini"}'
    assert len(calls["groq"]) == 1 and len(calls["gemini"]) == 1


async def test_a_document_uploads_without_a_groq_key(client, fake_ai, monkeypatch):
    """The whole upload works with Gemini doing the reading."""
    from app.services import document_processor as dp
    from tests.helpers import DOCX_MIME, make_docx

    async def gemini_json(prompt, **kwargs):
        assert kwargs.get("json_mode") is True
        return json.dumps(fake_ai["state"]["extraction"])

    monkeypatch.setattr(settings, "GROQ_API_KEY", "")
    monkeypatch.setattr(dp, "json_completion", jc.json_completion)  # undo the test stand-in
    monkeypatch.setattr(jc, "gemini_generate", gemini_json)
    response = await client.post("/api/estate/upload", files={"file": ("policy.docx", make_docx(["Policy"]), DOCX_MIME)})
    assert response.status_code == 200
    assert response.json()["document"]["fileType"] == "insurance_policy"
