"""
Gemini client
-------------
Single place for Google Gemini calls (free tier), using the current `google-genai` SDK.
Used for scanned-document OCR, photo descriptions, and embeddings.
"""

from typing import Any
from google import genai
from google.genai import types
from app.core.config import settings

_client: genai.Client | None = None

EMBEDDING_DIMENSIONS = 768
MAX_EMBED_CHARS = 8000


def _get_client() -> genai.Client:
    global _client
    if _client is None:
        if not settings.GEMINI_API_KEY:
            raise RuntimeError("GEMINI_API_KEY is not set. Add it to apps/api/.env.")
        _client = genai.Client(
            api_key=settings.GEMINI_API_KEY,
            http_options=types.HttpOptions(
                timeout=60_000,  # milliseconds
                # Free tiers return 429 (rate limit) and occasional 5xx errors: retry a few times.
                retry_options=types.HttpRetryOptions(
                    attempts=3,
                    initial_delay=1.0,
                    max_delay=10.0,
                    http_status_codes=[429, 500, 502, 503, 504],
                ),
            ),
        )
    return _client


async def gemini_generate(
    contents: Any,
    *,
    temperature: float = 0.2,
    max_output_tokens: int = 2048,
) -> str:
    """Generate text from a prompt, or from a list mixing prompt strings and media parts."""
    response = await _get_client().aio.models.generate_content(
        model=settings.GEMINI_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(
            temperature=temperature,
            max_output_tokens=max_output_tokens,
        ),
    )
    return response.text or ""


def image_part(data: bytes, mime_type: str) -> types.Part:
    return types.Part.from_bytes(data=data, mime_type=mime_type)


async def gemini_embed(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float]:
    """Embed text. Use RETRIEVAL_DOCUMENT for stored memories and RETRIEVAL_QUERY for searches."""
    response = await _get_client().aio.models.embed_content(
        model=settings.GEMINI_EMBEDDING_MODEL,
        contents=text[:MAX_EMBED_CHARS],
        config=types.EmbedContentConfig(
            task_type=task_type,
            output_dimensionality=EMBEDDING_DIMENSIONS,
        ),
    )
    if not response.embeddings or response.embeddings[0].values is None:
        raise RuntimeError("Gemini returned no embedding.")
    return list(response.embeddings[0].values)
