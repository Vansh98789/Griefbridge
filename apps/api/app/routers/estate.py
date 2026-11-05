"""
Estate Router
-------------
Handles document upload, processing, and retrieval.
"""

import os
import uuid
import aiofiles
from fastapi import APIRouter, UploadFile, File, HTTPException, Header, Depends
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.core.config import settings
from app.models.estate import EstateDocument
from app.services.document_processor import process_document
import tempfile

router = APIRouter(prefix="/api/estate", tags=["estate"])

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".doc", ".docx"}
MAX_SIZE_BYTES = settings.MAX_FILE_SIZE_MB * 1024 * 1024


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Upload and process an estate document."""
    # Validate file type
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"File type {ext} not supported. Use PDF, PNG, JPG, or DOCX.",
        )

    # Read file content
    content = await file.read()

    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum size is {settings.MAX_FILE_SIZE_MB}MB.",
        )

    # Save to temp file for processing
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        # Create initial DB record
        doc = EstateDocument(
            user_id=x_user_id,
            file_name=file.filename or f"document{ext}",
            file_type="other",  # Will be updated after processing
            file_size_bytes=len(content),
            processed=False,
        )
        db.add(doc)
        await db.flush()

        # Process document with AI
        result = await process_document(tmp_path, file.filename or f"document{ext}")

        # Update DB record with extracted data
        doc.extracted_data = result["extracted_data"]
        doc.raw_text = result["raw_text"]
        doc.file_type = result["extracted_data"].get("documentType", "other")
        doc.processed = True

        await db.commit()
        await db.refresh(doc)

        return JSONResponse(
            content={
                "document": {
                    "id": str(doc.id),
                    "userId": doc.user_id,
                    "fileName": doc.file_name,
                    "fileType": doc.file_type,
                    "fileUrl": doc.file_url,
                    "uploadedAt": doc.uploaded_at.isoformat(),
                    "processed": doc.processed,
                    "extractedData": doc.extracted_data,
                }
            }
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")
    finally:
        os.unlink(tmp_path)


@router.get("/documents")
async def get_documents(
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Get all estate documents for a user."""
    result = await db.execute(
        select(EstateDocument)
        .where(EstateDocument.user_id == x_user_id)
        .order_by(EstateDocument.uploaded_at.desc())
    )
    documents = result.scalars().all()

    return {
        "documents": [
            {
                "id": str(doc.id),
                "userId": doc.user_id,
                "fileName": doc.file_name,
                "fileType": doc.file_type,
                "fileUrl": doc.file_url,
                "uploadedAt": doc.uploaded_at.isoformat(),
                "processed": doc.processed,
                "extractedData": doc.extracted_data,
            }
            for doc in documents
        ]
    }


@router.get("/tasks")
async def get_tasks(
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Get all action items extracted from documents."""
    from app.models.estate import ActionItem
    result = await db.execute(
        select(ActionItem)
        .where(ActionItem.user_id == x_user_id)
        .order_by(ActionItem.priority, ActionItem.created_at)
    )
    tasks = result.scalars().all()

    return {
        "tasks": [
            {
                "id": str(t.id),
                "title": t.title,
                "description": t.description,
                "category": t.category,
                "priority": t.priority,
                "timeline": t.timeline,
                "completed": t.completed,
                "dueDate": t.due_date.isoformat() if t.due_date else None,
                "legalContext": t.legal_context,
            }
            for t in tasks
        ]
    }


@router.patch("/tasks/{task_id}")
async def update_task(
    task_id: str,
    body: dict,
    x_user_id: str = Header(..., alias="X-User-Id"),
    db: AsyncSession = Depends(get_db),
):
    """Update a task (mark complete, etc.)."""
    from app.models.estate import ActionItem
    result = await db.execute(
        select(ActionItem).where(
            ActionItem.id == uuid.UUID(task_id),
            ActionItem.user_id == x_user_id,
        )
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if "completed" in body:
        task.completed = body["completed"]

    await db.commit()
    return {"success": True}
