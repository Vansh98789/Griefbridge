"""
Memory Vault Router
-------------------
Handles memory upload, processing, listing, editing, deletion and semantic search.
"""

import os
import uuid
import tempfile
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.core.usage import limit_usage
from app.core.config import settings
from app.models.memory import MemoryItem
from app.services import storage_service
from app.services.file_validation import invalid_file_message, matches_extension
from app.services.groq_client import GROQ_MAX_AUDIO_BYTES
from app.services.memory_service import (
    TRANSCRIBABLE_EXTENSIONS,
    describe_photo,
    generate_embedding,
    rank_by_similarity,
    transcribe_audio,
)

router = APIRouter(prefix="/api/vault", tags=["vault"])

PHOTO_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}
AUDIO_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg"}
ALLOWED_MEDIA = PHOTO_EXTENSIONS | AUDIO_EXTENSIONS | {".mp4", ".mov", ".webm"}
MAX_SIZE_BYTES = settings.MAX_FILE_SIZE_MB * 1024 * 1024


class SearchRequest(BaseModel):
    query: str = Field(min_length=1, max_length=2000)
    limit: int = Field(default=8, ge=1, le=20)


class MemoryUpdate(BaseModel):
    caption: str = Field(max_length=300)


def _memory_to_dict(m: MemoryItem) -> dict:
    return {
        "id": str(m.id),
        "userId": m.user_id,
        "type": m.memory_type,
        "fileUrl": storage_service.signed_url(m.file_url),
        "content": m.content,
        "caption": m.caption,
        "uploadedAt": m.uploaded_at.isoformat(),
        "processed": m.processed,
    }


def _embedding_text(caption: str, content: str | None) -> str:
    """What gets embedded: what the person wrote or said, plus the description or transcript."""
    return "\n".join(part for part in (caption.strip(), content) if part)


async def _get_own_memory(db: AsyncSession, user_id: str, memory_id: str) -> MemoryItem:
    try:
        memory_uuid = uuid.UUID(memory_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid memory id")
    result = await db.execute(
        select(MemoryItem).where(MemoryItem.id == memory_uuid, MemoryItem.user_id == user_id)
    )
    memory = result.scalar_one_or_none()
    if not memory:
        raise HTTPException(status_code=404, detail="Memory not found")
    return memory


@router.post("/upload", dependencies=[Depends(limit_usage("vault_upload"))])
async def upload_memory(
    file: UploadFile = File(...),
    caption: str = "",
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Upload a memory (photo, audio, video) to the vault."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_MEDIA:
        raise HTTPException(status_code=400, detail=f"File type {ext} not supported.")

    content = await file.read()
    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum size is {settings.MAX_FILE_SIZE_MB}MB.",
        )
    if not matches_extension(ext, content):
        raise HTTPException(status_code=400, detail=invalid_file_message(ext))

    # Determine memory type
    if ext in PHOTO_EXTENSIONS:
        memory_type = "photo"
    elif ext in AUDIO_EXTENSIONS:
        memory_type = "voice_memo"
    else:
        memory_type = "video"

    memory_id = uuid.uuid4()

    # Keep the original in private storage (if configured) so photos can be shown later.
    file_key = None
    if storage_service.is_configured():
        key = f"{user_id}/memories/{memory_id}{ext}"
        try:
            await storage_service.upload_bytes(key, content, file.content_type)
        except Exception as e:
            print(f"Storage upload failed: {e}")
            raise HTTPException(
                status_code=502, detail="Could not save the file. Please try again."
            )
        file_key = key

    # Save temp file for processing
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    notices: list[str] = []
    try:
        text_content: str | None = None  # a transcript (audio/video) or a description (photo)

        if memory_type == "photo":
            text_content = await describe_photo(content, ext) or None
        elif ext not in TRANSCRIBABLE_EXTENSIONS:
            notices.append(
                f"{ext} files can't be transcribed, so this was saved without a transcript. "
                "An .mp4 version would work."
            )
        elif len(content) > GROQ_MAX_AUDIO_BYTES:
            notices.append(
                "This file is larger than 25 MB, which is the most the free transcription "
                "service accepts, so it was saved without a transcript."
            )
        else:
            text_content = await transcribe_audio(tmp_path) or None
            if not text_content:
                notices.append("We couldn't transcribe this recording, so it was saved without a transcript.")

        # Embed what the person wrote or said, not the file name
        embed_text = _embedding_text(caption, text_content)
        embedding = await generate_embedding(embed_text) if embed_text else []

        memory = MemoryItem(
            id=memory_id,
            user_id=user_id,
            memory_type=memory_type,
            file_url=file_key,
            content=text_content,
            caption=caption or file.filename,
            processed=True,
            embedding=embedding or None,
        )
        db.add(memory)
        await db.commit()
        await db.refresh(memory)

        return JSONResponse(content={"memory": _memory_to_dict(memory), "notices": notices})
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")
    finally:
        os.unlink(tmp_path)


@router.get("/memories")
async def get_memories(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get all memories for a user."""
    result = await db.execute(
        select(MemoryItem)
        .where(MemoryItem.user_id == user_id)
        .order_by(MemoryItem.uploaded_at.desc())
    )
    memories = result.scalars().all()

    return {"memories": [_memory_to_dict(m) for m in memories]}


@router.patch("/memories/{memory_id}", dependencies=[Depends(limit_usage("caption_edit"))])
async def update_memory(
    memory_id: str,
    body: MemoryUpdate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Change a memory's caption (add a note about it). The search index is refreshed to match."""
    memory = await _get_own_memory(db, user_id, memory_id)
    caption = body.caption.strip()
    memory.caption = caption or memory.caption
    embed_text = _embedding_text(caption, memory.content)
    memory.embedding = (await generate_embedding(embed_text) or None) if embed_text else None
    await db.commit()
    return {"memory": _memory_to_dict(memory)}


@router.delete("/memories/{memory_id}")
async def delete_memory(
    memory_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Permanently delete a memory and its stored file."""
    memory = await _get_own_memory(db, user_id, memory_id)
    stored_key = memory.file_url
    await db.delete(memory)
    await db.commit()

    try:
        await storage_service.delete_object(stored_key)
    except Exception as e:
        print(f"Could not delete stored file {stored_key}: {e}")
    return {"success": True}


@router.post("/search", dependencies=[Depends(limit_usage("vault_search"))])
async def search_memories(
    body: SearchRequest,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Find the memories most relevant to a question (semantic search)."""
    result = await db.execute(
        select(MemoryItem)
        .where(MemoryItem.user_id == user_id)
        .order_by(MemoryItem.uploaded_at.desc())
    )
    memories = result.scalars().all()
    if not memories:
        return {"memories": []}

    query_embedding = await generate_embedding(body.query, "RETRIEVAL_QUERY")
    if query_embedding:
        ranked = rank_by_similarity(
            query_embedding, [(m, m.embedding) for m in memories], body.limit
        )
    else:
        ranked = memories[: body.limit]  # embedding unavailable: fall back to newest

    return {"memories": [_memory_to_dict(m) for m in ranked]}
