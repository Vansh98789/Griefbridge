"""
Drafts Router
-------------
"Handle It For Me": a first draft of a letter or email for a task, saved per task so the user
can edit it, come back to it, and send it when they are ready.
"""

import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StrictBool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.core.usage import limit_usage
from app.models.draft import TaskDraft
from app.models.estate import ActionItem, EstateDocument
from app.models.profile import UserProfile
from app.services.letter_service import (
    CHECK_NUMBER,
    LETTER_CATEGORIES,
    DraftError,
    find_placeholders,
    generate_letter,
)

router = APIRouter(prefix="/api/estate", tags=["drafts"])


class GenerateRequest(BaseModel):
    # Must be true to replace a draft that already exists; the page asks the user first.
    replace: StrictBool = False
    # Take the facts from this document instead of the task's own document.
    documentId: Optional[uuid.UUID] = None


class DraftSave(BaseModel):
    subject: str = Field(max_length=200)
    body: str = Field(min_length=1, max_length=6000)


def _to_dict(draft: TaskDraft) -> dict:
    text = f"{draft.subject}\n{draft.body}"
    return {
        "taskId": str(draft.task_id),
        "subject": draft.subject,
        "body": draft.body,
        "sources": draft.sources or [],
        # Worked out from the text as it is now, so it stays right as the user edits.
        "placeholders": find_placeholders(text),
        "flaggedNumbers": text.count(CHECK_NUMBER),
        "documentId": str(draft.source_document_id) if draft.source_document_id else None,
        "updatedAt": draft.updated_at.isoformat() if draft.updated_at else None,
    }


async def _get_task(db: AsyncSession, user_id: str, task_id: str) -> ActionItem:
    try:
        task_uuid = uuid.UUID(task_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid task id")
    result = await db.execute(
        select(ActionItem).where(ActionItem.id == task_uuid, ActionItem.user_id == user_id)
    )
    task = result.scalar_one_or_none()
    if not task:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


async def _get_draft(db: AsyncSession, user_id: str, task: ActionItem) -> Optional[TaskDraft]:
    result = await db.execute(
        select(TaskDraft).where(TaskDraft.user_id == user_id, TaskDraft.task_id == task.id)
    )
    return result.scalar_one_or_none()


@router.get("/tasks/{task_id}/draft")
async def get_draft(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """The saved draft for a task, or null if there isn't one yet."""
    task = await _get_task(db, user_id, task_id)
    draft = await _get_draft(db, user_id, task)
    return {"draft": _to_dict(draft) if draft else None}


@router.post("/tasks/{task_id}/draft/generate", dependencies=[Depends(limit_usage("draft"))])
async def generate_draft(
    task_id: str,
    payload: Optional[GenerateRequest] = None,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Write a first draft. If one already exists, it is only replaced when `replace` is true."""
    payload = payload or GenerateRequest()
    task = await _get_task(db, user_id, task_id)
    if task.category not in LETTER_CATEGORIES:
        raise HTTPException(status_code=400, detail="This task doesn't need a letter.")

    existing = await _get_draft(db, user_id, task)
    if existing and not payload.replace:
        raise HTTPException(
            status_code=409,
            detail="There is already a draft for this task. Confirm to replace it.",
        )

    # The document the facts come from: the one the user picked, else the task's own.
    document: Optional[EstateDocument] = None
    document_id = payload.documentId or task.document_id
    if document_id:
        result = await db.execute(
            select(EstateDocument).where(
                EstateDocument.id == document_id, EstateDocument.user_id == user_id
            )
        )
        document = result.scalar_one_or_none()
        if document is None and payload.documentId:
            raise HTTPException(status_code=404, detail="Document not found")

    profile = (await db.execute(
        select(UserProfile).where(UserProfile.user_id == user_id)
    )).scalar_one_or_none()

    try:
        letter = await generate_letter(
            task,
            document,
            profile.loved_one_name if profile else None,
            profile.date_of_passing if profile else None,
        )
    except DraftError as e:
        raise HTTPException(status_code=502, detail=str(e))

    draft = existing or TaskDraft(user_id=user_id, task_id=task.id)
    draft.subject = letter.subject
    draft.body = letter.body
    draft.sources = letter.sources
    draft.source_document_id = document.id if document else None
    db.add(draft)
    await db.commit()
    await db.refresh(draft)
    return {"draft": _to_dict(draft)}


@router.put("/tasks/{task_id}/draft")
async def save_draft(
    task_id: str,
    body: DraftSave,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Save the user's edits to a draft."""
    task = await _get_task(db, user_id, task_id)
    draft = await _get_draft(db, user_id, task)
    if draft is None:
        raise HTTPException(status_code=404, detail="There is no draft for this task yet")
    draft.subject = body.subject.strip()
    draft.body = body.body
    await db.commit()
    await db.refresh(draft)
    return {"draft": _to_dict(draft)}


@router.delete("/tasks/{task_id}/draft")
async def delete_draft(
    task_id: str,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Remove a draft."""
    task = await _get_task(db, user_id, task_id)
    draft = await _get_draft(db, user_id, task)
    if draft is not None:
        await db.delete(draft)
        await db.commit()
    return {"success": True}
