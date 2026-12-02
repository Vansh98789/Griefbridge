"""
JSON completion
---------------
One place for the "give me JSON" AI calls: reading documents and drafting letters.

Groq is used when it is set up, because it is fast and its free tier is generous. If there is no
GROQ_API_KEY, or Groq fails (down, rate limited, timed out), Gemini answers instead, so a missing
or broken Groq account never stops someone from uploading a document.
"""
import logging

from app.core.config import settings
from app.services.gemini_client import gemini_generate
from app.services.groq_client import groq_json_completion

logger = logging.getLogger(__name__)


async def json_completion(prompt: str, max_tokens: int = 4096, temperature: float = 0.1) -> str:
    """Returns the model's raw JSON text. Raises only if both Groq and Gemini fail."""
    if settings.GROQ_API_KEY:
        try:
            return await groq_json_completion(prompt, max_tokens=max_tokens, temperature=temperature)
        except Exception as e:
            logger.warning("Groq failed, using Gemini instead: %s", e)
    return await gemini_generate(
        prompt,
        temperature=temperature,
        max_output_tokens=max_tokens,
        json_mode=True,
    )
