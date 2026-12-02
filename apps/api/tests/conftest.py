"""
Shared test setup.

The API runs against an in-memory SQLite database, the user is faked, and every outside call
(Gemini, Groq, file storage) is replaced, so the tests need no keys and no network.
"""

import json

import httpx
import pytest
import pytest_asyncio
from fastapi import FastAPI
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.core.auth import get_current_user_id
from app.core.config import settings
from app.core.database import Base, get_db
from app.routers import account, conversations, dashboard, drafts, estate, files, notifications, profile, usage, vault
from app.services import document_processor as dp
from app.services import storage_service

@pytest.fixture(autouse=True)
def _no_local_file_storage(monkeypatch):
    """Tests never write to the real uploads folder; test_local_storage.py points it at a temp dir."""
    monkeypatch.setattr(settings, "LOCAL_STORAGE_ENABLED", False)


@pytest.fixture(autouse=True)
def _no_usage_limits(monkeypatch):
    """Fair-use limits are off by default in tests; test_usage.py turns them on."""
    monkeypatch.setattr(settings, "USAGE_LIMITS_ENABLED", False)


# ---------- app + database ----------
@pytest_asyncio.fixture
async def engine():
    engine = create_async_engine(
        "sqlite+aiosqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,  # one shared connection, so the in-memory database persists
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield engine
    await engine.dispose()


@pytest.fixture
def current_user():
    return {"id": "user_A"}


@pytest_asyncio.fixture
async def client(engine, current_user):
    sessions = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async def override_db():
        async with sessions() as session:
            yield session

    app = FastAPI()
    app.include_router(estate.router)
    app.include_router(drafts.router)
    app.include_router(vault.router)
    app.include_router(profile.router)
    app.include_router(notifications.router)
    app.include_router(dashboard.router)
    app.include_router(account.router)
    app.include_router(conversations.router)
    app.include_router(files.router)
    app.include_router(usage.router)
    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_current_user_id] = lambda: current_user["id"]

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
        yield c


# ---------- outside services replaced ----------
@pytest.fixture
def stored_files(monkeypatch):
    """Turns file storage on with a fake uploader/deleter; returns the dict of stored files."""
    stored: dict[str, tuple[int, str | None]] = {}

    async def fake_upload(key, data, content_type=None):
        stored[key] = (len(data), content_type)

    async def fake_delete(key):
        stored.pop(key, None)

    monkeypatch.setattr(settings, "R2_ACCOUNT_ID", "acct123")
    monkeypatch.setattr(settings, "R2_ACCESS_KEY_ID", "AKIATEST")
    monkeypatch.setattr(settings, "R2_SECRET_ACCESS_KEY", "secret")
    monkeypatch.setattr(settings, "R2_BUCKET_NAME", "bucket")
    monkeypatch.setattr(storage_service, "upload_bytes", fake_upload)
    monkeypatch.setattr(storage_service, "delete_object", fake_delete)
    return stored


@pytest.fixture
def fake_ai(monkeypatch):
    """Replaces Gemini/Groq calls. Tests can tweak the returned `calls` and `state`."""
    state = {
        "transcript": "we went fishing at the lake",
        "gemini_transcript": "we went sailing on the bay",
        "photo_description": "A man fishing from a small boat at sunrise.",
        "extraction": {
            "documentType": "insurance_policy",
            "summary": "A life insurance policy.",
            "actionItems": [
                {"title": "File the life insurance claim", "category": "insurance",
                 "priority": "critical", "timeline": "week1", "legalContext": "30 days"},
            ],
            "anomalies": [
                {"type": "expiring_soon", "description": "Policy lapses soon.",
                 "urgency": "high", "suggestedAction": "File now."},
            ],
        },
    }
    calls = {"transcribe": [], "gemini_transcribe": [], "embed": [], "describe": [], "groq_prompts": []}
    vectors = {"fishing": [1.0, 0.0, 0.0], "cooking": [0.0, 1.0, 0.0], "music": [0.0, 0.0, 1.0]}

    async def fake_embed(text, task_type="RETRIEVAL_DOCUMENT"):
        calls["embed"].append((text, task_type))
        for word, vector in vectors.items():
            if word in text.lower():
                return vector
        return [0.3, 0.3, 0.3]

    async def fake_transcribe(path):
        calls["transcribe"].append(path)
        return state["transcript"]

    async def fake_describe(content, ext):
        calls["describe"].append(ext)
        return state["photo_description"]

    async def fake_groq(prompt, **kwargs):
        calls["groq_prompts"].append(prompt)
        return json.dumps(state["extraction"])

    monkeypatch.setattr(vault, "generate_embedding", fake_embed)
    monkeypatch.setattr(vault, "transcribe_audio", fake_transcribe)

    async def fake_gemini_transcribe(path, ext):
        calls["gemini_transcribe"].append(ext)
        return state["gemini_transcript"]

    monkeypatch.setattr(vault, "transcribe_with_gemini", fake_gemini_transcribe)
    monkeypatch.setattr(vault, "describe_photo", fake_describe)
    monkeypatch.setattr(dp, "json_completion", fake_groq)
    return {"state": state, "calls": calls}
