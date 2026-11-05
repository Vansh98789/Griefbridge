"""
Memory Service — Gemini version (free tier)
"""
import google.generativeai as genai
from app.core.config import settings

genai.configure(api_key=settings.GEMINI_API_KEY)


async def generate_embedding(text: str) -> list[float]:
    """Generate a text embedding using Gemini embedding model."""
    try:
        result = genai.embed_content(
            model="models/text-embedding-004",
            content=text[:8000],
            task_type="retrieval_document",
        )
        return result["embedding"]
    except Exception as e:
        print(f"Embedding error: {e}")
        return []


async def transcribe_audio(file_path: str) -> str:
    """
    Gemini 1.5 Flash supports audio transcription via file upload.
    For simplicity, we return a placeholder — full Whisper-equivalent
    requires uploading the file to Gemini Files API.
    """
    try:
        import google.generativeai as genai
        audio_file = genai.upload_file(file_path)
        model = genai.GenerativeModel("gemini-1.5-flash")
        response = model.generate_content([
            audio_file,
            "Please transcribe this audio recording accurately."
        ])
        return response.text or ""
    except Exception as e:
        print(f"Transcription error: {e}")
        return ""


async def generate_memorial_profile(memories: list[dict]) -> str:
    """Generate a brief style profile from memories."""
    if not memories:
        return "A person who was loved and remembered."

    memory_texts = [
        m.get("content") or m.get("caption") or ""
        for m in memories
        if m.get("content") or m.get("caption")
    ]

    if not memory_texts:
        return "A person who was loved and remembered."

    combined = "\n".join(memory_texts[:20])

    model = genai.GenerativeModel(
        "gemini-1.5-flash",
        generation_config=genai.GenerationConfig(temperature=0.6, max_output_tokens=300),
    )

    response = model.generate_content(
        f"Based on these memories and captions about a person, write a brief profile "
        f"(3-5 sentences) describing their personality, interests, values, and way of speaking. "
        f"This will help an AI respond compassionately in their spirit to their loved ones.\n\n"
        f"Memories:\n{combined}"
    )

    return response.text or "A person who was loved and remembered."
