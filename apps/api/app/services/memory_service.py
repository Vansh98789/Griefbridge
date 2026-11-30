"""
Memory Service
--------------
- Embeddings, search and photo descriptions: Google Gemini (free tier)
- Audio/video transcription: Groq Whisper (free tier), with Gemini for files Groq can't take
"""
import math
from typing import Optional
from app.services.gemini_client import MEDIA_MIME_TYPES, gemini_embed, gemini_generate, gemini_transcribe, image_part
from app.services.groq_client import groq_transcribe

# Formats Groq's Whisper accepts. Video files are sent as-is; Whisper reads their audio track.
# .mov, and anything over Groq's 25 MB limit, is transcribed with Gemini instead.
TRANSCRIBABLE_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".mp4", ".webm"}


async def generate_embedding(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float]:
    """Embed text for semantic search. Returns [] on failure so the memory is still saved."""
    try:
        return await gemini_embed(text, task_type)
    except Exception as e:
        print(f"Embedding error: {e}")
        return []


async def transcribe_audio(file_path: str) -> str:
    """Transcribe an audio or video file with Groq's hosted Whisper model.

    Returns an empty string on failure so the memory is still saved without a transcript.
    """
    try:
        return await groq_transcribe(file_path)
    except Exception as e:
        print(f"Transcription error: {e}")
        return ""


# Every recording type the vault accepts can be transcribed by one service or the other.
FALLBACK_TRANSCRIBABLE_EXTENSIONS = set(MEDIA_MIME_TYPES)


async def transcribe_with_gemini(file_path: str, ext: str) -> str:
    """Transcribe with Gemini. Returns an empty string on failure so the memory is still saved."""
    try:
        return await gemini_transcribe(file_path, ext)
    except Exception as e:
        print(f"Gemini transcription error: {e}")
        return ""


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return dot / (norm_a * norm_b)


def rank_by_similarity(
    query_embedding: list[float],
    items: list[tuple[object, Optional[list[float]]]],
    limit: int,
) -> list[object]:
    """Return up to `limit` items, most similar to the query first.

    Items whose embedding is missing or of a different size (for example older memories
    saved before the embedding model changed) are skipped. If nothing can be compared,
    the first `limit` items are returned in their given order (newest first).
    """
    scored = [
        (cosine_similarity(query_embedding, embedding or []), item)
        for item, embedding in items
        if embedding and len(embedding) == len(query_embedding)
    ]
    if not scored:
        return [item for item, _ in items[:limit]]
    scored.sort(key=lambda pair: pair[0], reverse=True)
    return [item for _, item in scored[:limit]]


PHOTO_MIME_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".gif": "image/gif",
}
# Gemini accepts inline images up to roughly 20 MB per request; stay well under it.
MAX_DESCRIBE_BYTES = 15 * 1024 * 1024
DESCRIBE_PROMPT = (
    "Describe this photo in one or two plain, warm sentences so it can be found later by "
    "someone remembering a loved one: who or what is shown (people, places, objects), what is "
    "happening, and the setting or occasion if clear. Describe only what is visible. Do not "
    "guess names, ages or relationships. Return only the description."
)


async def describe_photo(content: bytes, ext: str) -> str:
    """Write a short description of a photo so photo memories can be searched and discussed.

    Returns an empty string if the photo is too large or the description fails; the photo is
    still saved.
    """
    mime = PHOTO_MIME_TYPES.get(ext.lower())
    if not mime or len(content) > MAX_DESCRIBE_BYTES:
        return ""
    try:
        text = await gemini_generate(
            [image_part(content, mime), DESCRIBE_PROMPT],
            temperature=0.2,
            max_output_tokens=300,
        )
        return text.strip()
    except Exception as e:
        print(f"Photo description error: {e}")
        return ""
