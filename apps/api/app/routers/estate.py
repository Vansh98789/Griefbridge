"""
Estate Router
-------------
Handles document upload, processing, and retrieval.
"""

import copy
import os
import uuid
import tempfile
from datetime import date
from typing import Optional
from fastapi import APIRouter, UploadFile, File, HTTPException, Depends, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, StrictBool
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import delete, select
from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.core.usage import limit_usage
from app.core.config import settings
from app.models.draft import TaskDraft
from app.models.estate import EstateDocument, ActionItem
from app.models.notification import NotificationDismissal
from app.services import storage_service
from app.services.deadlines import (
    EARLIEST_DATE,
    LATEST_DATE,
    get_date_of_passing,
    reset_to_suggested,
    to_datetime,
)
from app.services.document_processor import process_document
from app.services.estate_insights import build_estate_insights
from app.services.insights import resolve_today
from app.services.file_validation import invalid_file_message, matches_extension
from app.services.task_service import (
    VALID_DOCUMENT_TYPES,
    action_item_to_dict,
    action_items_from_extraction,
    ensure_checklist,
)

router = APIRouter(prefix="/api/estate", tags=["estate"])

# Legacy binary .doc files can't be read without extra tools; ask for .docx or PDF instead.
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".webp", ".docx"}
MAX_SIZE_BYTES = settings.MAX_FILE_SIZE_MB * 1024 * 1024


class TaskUpdate(BaseModel):
    """Send `completed`, `dueDate`, or both. `dueDate: null` goes back to the suggested date."""

    completed: Optional[StrictBool] = None  # only true/false; strings like "yes" are rejected
    dueDate: Optional[date] = None


class AnomalyUpdate(BaseModel):
    dismissed: StrictBool


def _document_to_dict(doc: EstateDocument) -> dict:
    return {
        "id": str(doc.id),
        "userId": doc.user_id,
        "fileName": doc.file_name,
        "fileType": doc.file_type,
        "fileUrl": storage_service.signed_url(doc.file_url),
        "uploadedAt": doc.uploaded_at.isoformat(),
        "processed": doc.processed,
        "extractedData": doc.extracted_data,
    }


@router.post("/upload", dependencies=[Depends(limit_usage("estate_upload"))])
async def upload_document(
    file: UploadFile = File(...),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Upload and process an estate document."""
    # Validate file type
    ext = os.path.splitext(file.filename or "")[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"File type {ext or '(none)'} not supported. Use PDF, PNG, JPG, WEBP, or DOCX. "
            "Older .doc files should be saved as .docx or PDF first.",
        )

    # Read file content
    content = await file.read()

    if len(content) > MAX_SIZE_BYTES:
        raise HTTPException(
            status_code=400,
            detail=f"File too large. Maximum size is {settings.MAX_FILE_SIZE_MB}MB.",
        )

    if not matches_extension(ext, content):
        raise HTTPException(status_code=400, detail=invalid_file_message(ext))

    document_id = uuid.uuid4()

    # Keep the original in private storage (if configured)
    file_key = None
    if storage_service.is_configured():
        key = f"{user_id}/documents/{document_id}{ext}"
        try:
            await storage_service.upload_bytes(key, content, file.content_type)
        except Exception as e:
            print(f"Storage upload failed: {e}")
            raise HTTPException(
                status_code=502, detail="Could not save the file. Please try again."
            )
        file_key = key

    # Save to temp file for processing
    with tempfile.NamedTemporaryFile(suffix=ext, delete=False) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        # Create initial DB record
        doc = EstateDocument(
            id=document_id,
            user_id=user_id,
            file_name=file.filename or f"document{ext}",
            file_type="other",  # Will be updated after processing
            file_url=file_key,
            file_size_bytes=len(content),
            processed=False,
        )
        db.add(doc)
        await db.flush()

        # Process document with AI
        result = await process_document(tmp_path, file.filename or f"document{ext}")
        extracted = result["extracted_data"]
        if not isinstance(extracted, dict):
            extracted = {}

        # Update DB record with extracted data
        document_type = extracted.get("documentType")
        doc.extracted_data = extracted
        doc.raw_text = result["raw_text"]
        doc.file_type = document_type if document_type in VALID_DOCUMENT_TYPES else "other"
        doc.processed = True

        # Save the AI-generated action items so they appear on the Tasks page
        tasks = action_items_from_extraction(
            extracted, user_id, doc.id, await get_date_of_passing(db, user_id)
        )
        db.add_all(tasks)

        await db.commit()
        await db.refresh(doc)

        return JSONResponse(
            content={
                "document": _document_to_dict(doc),
                "tasks": [action_item_to_dict(t) for t in tasks],
            }
        )
    except ValueError as e:
        # The file itself could not be read (corrupt PDF, invalid .docx, ...)
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Processing failed: {str(e)}")
    finally:
        os.unlink(tmp_path)


@router.get("/documents")
async def get_documents(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get all estate documents for a user."""
    result = await db.execute(
        select(EstateDocument)
        .where(EstateDocument.user_id == user_id)
        .order_by(EstateDocument.uploaded_at.desc())
    )
    documents = result.scalars().all()

    return {"documents": [_document_to_dict(doc) for doc in documents]}


@router.get("/insights")
async def get_insights(
    today: Optional[date] = Query(default=None, description="The user's local date, YYYY-MM-DD"),
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """What is worth a gentle look across all documents: ending dates, shared names, possible
    duplicates and papers that may be missing. Worked out from saved data; no AI is called."""
    documents = (await db.execute(
        select(EstateDocument)
        .where(EstateDocument.user_id == user_id)
        .order_by(EstateDocument.uploaded_at)
    )).scalars().all()
    dismissed = set((await db.execute(
        select(NotificationDismissal.key).where(NotificationDismissal.user_id == user_id)
    )).scalars().all())
    return build_estate_insights(list(documents), resolve_today(today), dismissed)


@router.get("/tasks")
async def get_tasks(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Get the user's checklist: default tasks plus action items from their documents.

    The default checklist is created the first time this is called.
    """
    await ensure_checklist(db, user_id)

    result = await db.execute(
        select(ActionItem)
        .where(ActionItem.user_id == user_id)
        .order_by(ActionItem.created_at, ActionItem.title)
    )
    tasks = result.scalars().all()

    return {"tasks": [action_item_to_dict(t) for t in tasks]}


@router.patch("/tasks/{task_id}")
async def update_task(
    task_id: str,
    body: TaskUpdate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Mark a task complete or incomplete, and/or change its due date."""
    sent = body.model_fields_set
    if not sent & {"completed", "dueDate"}:
        raise HTTPException(status_code=400, detail="Nothing to update")
    if "completed" in sent and body.completed is None:
        raise HTTPException(status_code=400, detail="completed must be true or false")
    if body.dueDate is not None and not (EARLIEST_DATE <= body.dueDate <= LATEST_DATE):
        raise HTTPException(status_code=422, detail="That date is out of range")

    try:
        task_uuid = uuid.UUID(task_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid task id")

    result = await db.execute(
        select(ActionItem).where(
            ActionItem.id == task_uuid,
            ActionItem.user_id == user_id,
        )
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")

    if "completed" in sent:
        task.completed = body.completed
    if "dueDate" in sent:
        if body.dueDate is None:
            reset_to_suggested(task, await get_date_of_passing(db, user_id))
        else:
            task.due_date = to_datetime(body.dueDate)
            task.due_source = "manual"

    await db.commit()
    return {"success": True, "task": action_item_to_dict(task)}


async def _get_own_document(db: AsyncSession, user_id: str, document_id: str) -> EstateDocument:
    try:
        document_uuid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid document id")
    result = await db.execute(
        select(EstateDocument).where(
            EstateDocument.id == document_uuid,
            EstateDocument.user_id == user_id,
        )
    )
    doc = result.scalar_one_or_none()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.delete("/documents/{document_id}")
async def delete_document(
    document_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Permanently delete a document, the tasks generated from it, and the stored file."""
    doc = await _get_own_document(db, user_id, document_id)
    stored_key = doc.file_url

    tasks = await db.execute(
        select(ActionItem).where(ActionItem.document_id == doc.id, ActionItem.user_id == user_id)
    )
    for task in tasks.scalars().all():
        # Remove the drafts first; the database would otherwise refuse to delete the task.
        await db.execute(delete(TaskDraft).where(TaskDraft.task_id == task.id))
        await db.delete(task)
    await db.delete(doc)
    await db.commit()

    # The database rows are gone; remove the file too. A storage hiccup shouldn't undo the delete.
    try:
        await storage_service.delete_object(stored_key)
    except Exception as e:
        print(f"Could not delete stored file {stored_key}: {e}")
    return {"success": True}


@router.patch("/documents/{document_id}/anomalies/{index}")
async def update_anomaly(
    document_id: str,
    index: int,
    body: AnomalyUpdate,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Dismiss (or restore) one alert on a document so it stays dismissed across visits."""
    doc = await _get_own_document(db, user_id, document_id)

    # Copy before editing: SQLAlchemy only notices a JSON column changing when it is reassigned.
    extracted = copy.deepcopy(doc.extracted_data) if isinstance(doc.extracted_data, dict) else {}
    anomalies = extracted.get("anomalies")
    if not isinstance(anomalies, list) or not 0 <= index < len(anomalies):
        raise HTTPException(status_code=404, detail="Alert not found")

    anomalies[index]["dismissed"] = body.dismissed
    doc.extracted_data = extracted
    await db.commit()
    return {"success": True}
