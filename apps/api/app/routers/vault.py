"""
Memory Vault Router
-------------------
Handles memory upload, processing, and memorial chat.
"""

import os
import uuid
import tempfile
from fastapi import APIRouter, UploadFile, File, HTTPException, Header, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.core.config import settings
from app.models.memory import MemoryItem
from app.services.memory_service import generate_embedding, transcribe_audio

router = APIRouter(prefix="/api/vault", tags=["vault"])

ALLOWED_MEDIA = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif",
    ".mp3", ".wav", ".m4a", ".ogg",
    ".mp4", ".mov", ".webm",
}


@router.post("/upload")
async def upload_memory(
    file: UploadFile = File(...),
    caption: str = "",
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Upload a memory (photo, audio, video) to the vault."""
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_MEDIA:
        raise HTTPException(status_code=400, detail=f"File type {ext} not supported.")

    content = await file.read()

    # Determine memory type
    if ext in {".png", ".jpg", ".jpeg", ".webp", ".gif"}:
        memory_type = "photo"
    elif ext in {".mp3", ".wav", ".m4a", ".ogg"}:
        memory_type = "voice_memo"
    else:
        memory_type = "video"

    # Save temp file
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        transcription = None
        embedding = None

        # Transcribe audio
        if memory_type == "voice_memo":
            transcription = await transcribe_audio(tmp_path)

        # Generate embedding for semantic search
        embed_text = caption or transcription or f"{memory_type} memory"
        if embed_text:
            embedding = await generate_embedding(embed_text)

        memory = MemoryItem(
            user_id=x_user_id,
            memory_type=memory_type,
            content=transcription,
            caption=caption or file.filename,
            processed=True,
            embedding=embedding[:100] if embedding else None,  # Store partial for demo
        )
        db.add(memory)
        await db.commit()
        await db.refresh(memory)

        return JSONResponse(
            content={
                "memory": {
                    "id": str(memory.id),
                    "userId": memory.user_id,
                    "type": memory.memory_type,
                    "fileUrl": None,
                    "content": memory.content,
                    "caption": memory.caption,
                    "uploadedAt": memory.uploaded_at.isoformat(),
                    "processed": memory.processed,
                }
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Upload failed: {str(e)}")
    finally:
        os.unlink(tmp_path)


@router.get("/memories")
async def get_memories(
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Get all memories for a user."""
    result = await db.execute(
        select(MemoryItem)
        .where(MemoryItem.user_id == x_user_id)
        .order_by(MemoryItem.uploaded_at.desc())
    )
    memories = result.scalars().all()

    return {
        "memories": [
            {
                "id": str(m.id),
                "userId": m.user_id,
                "type": m.memory_type,
                "fileUrl": m.file_url,
                "content": m.content,
                "caption": m.caption,
                "uploadedAt": m.uploaded_at.isoformat(),
                "processed": m.processed,
            }
            for m in memories
        ]
    }
