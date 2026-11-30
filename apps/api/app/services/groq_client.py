"""
Groq client
-----------
Thin httpx wrapper around Groq's OpenAI-compatible REST API (free tier).
Used for audio transcription (Whisper) and JSON document extraction.

Free tiers return 429 (rate limit) and occasional 5xx errors. Those are retried a few times
with a short wait before giving up.
"""

import asyncio
import os
import httpx
from app.core.config import settings

GROQ_BASE_URL = "https://api.groq.com/openai/v1"
# Groq's free tier rejects audio files larger than 25 MB.
GROQ_MAX_AUDIO_BYTES = 25 * 1024 * 1024

RETRY_STATUS_CODES = {429, 500, 502, 503, 504}
MAX_ATTEMPTS = 3
MAX_WAIT_SECONDS = 10.0


def _headers() -> dict[str, str]:
    if not settings.GROQ_API_KEY:
        raise RuntimeError("GROQ_API_KEY is not set. Add it to apps/api/.env.")
    return {"Authorization": f"Bearer {settings.GROQ_API_KEY}"}


def _wait_seconds(response: httpx.Response | None, attempt: int) -> float:
    """How long to wait before the next try: Retry-After if given, else 1s, 2s, 4s..."""
    if response is not None:
        retry_after = response.headers.get("retry-after")
        if retry_after:
            try:
                return min(float(retry_after), MAX_WAIT_SECONDS)
            except ValueError:
                pass
    return min(2.0 ** attempt, MAX_WAIT_SECONDS)


async def _post(client: httpx.AsyncClient, url: str, **kwargs) -> httpx.Response:
    """POST with retries on rate limits, server errors and network failures."""
    last_error: Exception | None = None
    for attempt in range(MAX_ATTEMPTS):
        response: httpx.Response | None = None
        try:
            response = await client.post(url, headers=_headers(), **kwargs)
            if response.status_code not in RETRY_STATUS_CODES:
                break
            last_error = RuntimeError(f"Groq API error {response.status_code}: {response.text[:300]}")
        except httpx.TransportError as e:
            last_error = e
        if attempt < MAX_ATTEMPTS - 1:
            await asyncio.sleep(_wait_seconds(response, attempt))
    else:
        raise RuntimeError(f"Groq is not responding after {MAX_ATTEMPTS} tries: {last_error}")

    if response.is_error:
        raise RuntimeError(f"Groq API error {response.status_code}: {response.text[:300]}")
    return response


def _read_bytes(path: str) -> bytes:
    with open(path, "rb") as f:
        return f.read()


async def groq_json_completion(prompt: str, max_tokens: int = 4096, temperature: float = 0.1) -> str:
    """Run a chat completion in JSON mode and return the raw JSON string.

    Groq's JSON mode requires the word "JSON" in the prompt; the extraction
    prompt already contains it.
    """
    payload = {
        "model": settings.GROQ_CHAT_MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "temperature": temperature,
        "max_tokens": max_tokens,
        "response_format": {"type": "json_object"},
    }
    async with httpx.AsyncClient(timeout=60) as client:
        response = await _post(client, f"{GROQ_BASE_URL}/chat/completions", json=payload)
        return response.json()["choices"][0]["message"]["content"] or ""


async def groq_transcribe(file_path: str) -> str:
    """Transcribe an audio file with Groq's hosted Whisper model."""
    size = os.path.getsize(file_path)
    if size > GROQ_MAX_AUDIO_BYTES:
        raise ValueError(
            f"Audio file is {size / 1024 / 1024:.1f} MB; Groq's free tier allows up to 25 MB."
        )

    audio_bytes = await asyncio.to_thread(_read_bytes, file_path)

    async with httpx.AsyncClient(timeout=120) as client:
        response = await _post(
            client,
            f"{GROQ_BASE_URL}/audio/transcriptions",
            data={"model": settings.GROQ_WHISPER_MODEL, "response_format": "json"},
            files={"file": (os.path.basename(file_path), audio_bytes)},
        )
        return (response.json().get("text") or "").strip()
