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


# Errors where another model may well succeed: overloaded, out of quota, a server error, or a model
# this key can't use. A bad request or bad key fails the same way on every model, so it isn't retried.
RETRYABLE_MODEL_STATUSES = {404, 429, 500, 502, 503, 504}


def gemini_models() -> list[str]:
    """GEMINI_MODEL first, then GEMINI_FALLBACK_MODELS, each listed once."""
    names = [settings.GEMINI_MODEL, *settings.GEMINI_FALLBACK_MODELS.split(",")]
    return list(dict.fromkeys(name.strip() for name in names if name and name.strip()))


def is_retryable_model_error(error: Exception) -> bool:
    status = getattr(error, "code", None)
    return isinstance(status, int) and status in RETRYABLE_MODEL_STATUSES


async def gemini_generate(
    contents: Any,
    *,
    temperature: float = 0.2,
    max_output_tokens: int = 2048,
    json_mode: bool = False,
) -> str:
    """Generate text from a prompt, or from a list mixing prompt strings and media parts.

    With json_mode, Gemini is asked to return only JSON.

    If the main model is overloaded or out of quota, the next model in the list is tried. Free-tier
    models often answer "503 high demand" for minutes at a time.
    """
    models = gemini_models()
    for index, model in enumerate(models):
        try:
            response = await _get_client().aio.models.generate_content(
                model=model,
                contents=contents,
                config=types.GenerateContentConfig(
                    temperature=temperature,
                    max_output_tokens=max_output_tokens,
                    response_mime_type="application/json" if json_mode else None,
                ),
            )
            return response.text or ""
        except Exception as e:
            if not is_retryable_model_error(e) or index == len(models) - 1:
                raise
            print(f"Gemini model {model} is unavailable right now ({getattr(e, 'code', '?')}); trying {models[index + 1]}.")
    raise RuntimeError("No Gemini model is configured.")  # only if the list is empty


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


# ---------- transcripts for recordings Groq can't take ----------
MEDIA_MIME_TYPES = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".m4a": "audio/mp4",
    ".ogg": "audio/ogg",
    ".mp4": "video/mp4",
    ".mov": "video/quicktime",
    ".webm": "video/webm",
}
# Videos are processed by Google before they can be read; wait at most this long.
FILE_READY_TIMEOUT_SECONDS = 120
FILE_POLL_SECONDS = 2

TRANSCRIBE_PROMPT = (
    "Write out, word for word, everything that is said in this recording. "
    "Only the spoken words, as plain text, with no headings, labels, timestamps or commentary. "
    "If nobody speaks, reply with nothing at all."
)


async def gemini_transcribe(file_path: str, ext: str) -> str:
    """Transcribe a recording with Gemini. Used for files Groq can't take (.mov, over 25 MB).

    The file is uploaded to Gemini's file store, read, and then deleted straight away. Raises on
    failure; the caller decides what to do.
    """
    import asyncio

    mime_type = MEDIA_MIME_TYPES.get(ext.lower())
    if not mime_type:
        raise ValueError(f"Gemini can't transcribe {ext} files.")
    client = _get_client()
    uploaded = await client.aio.files.upload(file=file_path, config=types.UploadFileConfig(mime_type=mime_type))
    try:
        waited = 0
        while uploaded.state == types.FileState.PROCESSING:
            if waited >= FILE_READY_TIMEOUT_SECONDS:
                raise TimeoutError("The recording took too long to prepare.")
            await asyncio.sleep(FILE_POLL_SECONDS)
            waited += FILE_POLL_SECONDS
            uploaded = await client.aio.files.get(name=uploaded.name)
        if uploaded.state == types.FileState.FAILED:
            raise RuntimeError("Gemini could not read the recording.")
        text = await gemini_generate(
            [types.Part.from_uri(file_uri=uploaded.uri, mime_type=uploaded.mime_type or mime_type), TRANSCRIBE_PROMPT],
            temperature=0.0,
            max_output_tokens=8192,
        )
        return text.strip()
    finally:
        try:
            await client.aio.files.delete(name=uploaded.name)
        except Exception as e:  # it expires on its own after 48 hours anyway
            print(f"Could not delete the uploaded recording from Gemini: {e}")
