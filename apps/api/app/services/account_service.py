"""
Account service
---------------
Gives a user everything GriefBridge holds about them (export), and removes all of it (delete).

Deleting is built to be safe to retry:
  1. The stored files are removed first. If any cannot be removed, nothing else is deleted and the
     user is asked to try again, so no file is ever left behind with nothing pointing to it.
  2. Only then are the database rows removed, in one step.
"""

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.draft import TaskDraft
from app.models.conversation import CompanionMessage, UserPreference
from app.models.estate import ActionItem, EstateDocument
from app.models.memory import MemoryItem
from app.models.notification import NotificationDismissal
from app.models.profile import UserProfile
from app.models.usage import UsageEvent
from app.services import conversation_service, storage_service
from app.services.task_service import action_item_to_dict

EXPORT_FORMAT = "griefbridge-export-v1"


class FilesNotRemoved(Exception):
    """Some stored files could not be deleted, so nothing was deleted."""

    def __init__(self, count: int):
        super().__init__(f"{count} stored file(s) could not be removed")
        self.count = count


async def export_user_data(db: AsyncSession, user_id: str) -> dict[str, Any]:
    profile = (await db.execute(
        select(UserProfile).where(UserProfile.user_id == user_id)
    )).scalar_one_or_none()
    documents = (await db.execute(
        select(EstateDocument).where(EstateDocument.user_id == user_id).order_by(EstateDocument.uploaded_at)
    )).scalars().all()
    tasks = (await db.execute(
        select(ActionItem).where(ActionItem.user_id == user_id).order_by(ActionItem.created_at)
    )).scalars().all()
    drafts = (await db.execute(
        select(TaskDraft).where(TaskDraft.user_id == user_id).order_by(TaskDraft.created_at)
    )).scalars().all()
    memories = (await db.execute(
        select(MemoryItem).where(MemoryItem.user_id == user_id).order_by(MemoryItem.uploaded_at)
    )).scalars().all()

    task_titles = {task.id: task.title for task in tasks}

    return {
        "format": EXPORT_FORMAT,
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "note": (
            "Links to your original files stop working after about an hour. Open or save the files "
            "you want while the links work, or export again later."
        ),
        "profile": (
            {
                "lovedOneName": profile.loved_one_name,
                "relationship": profile.relationship,
                "dateOfPassing": profile.date_of_passing.isoformat() if profile.date_of_passing else None,
            }
            if profile
            else None
        ),
        "documents": [
            {
                "id": str(doc.id),
                "fileName": doc.file_name,
                "documentType": doc.file_type,
                "uploadedAt": doc.uploaded_at.isoformat() if doc.uploaded_at else None,
                "extractedData": doc.extracted_data,
                "textExcerpt": doc.raw_text,
                "fileLink": storage_service.signed_url(doc.file_url),
            }
            for doc in documents
        ],
        "tasks": [action_item_to_dict(task) for task in tasks],
        "drafts": [
            {
                "taskId": str(draft.task_id),
                "taskTitle": task_titles.get(draft.task_id),
                "subject": draft.subject,
                "body": draft.body,
                "sources": draft.sources or [],
                "updatedAt": draft.updated_at.isoformat() if draft.updated_at else None,
            }
            for draft in drafts
        ],
        "conversations": await conversation_service.all_messages(db, user_id),
        "memories": [
            {
                "id": str(memory.id),
                "type": memory.memory_type,
                "note": memory.caption,
                "writtenDetails": memory.content,
                "uploadedAt": memory.uploaded_at.isoformat() if memory.uploaded_at else None,
                "fileLink": storage_service.signed_url(memory.file_url),
            }
            for memory in memories
        ],
    }


async def delete_user_data(db: AsyncSession, user_id: str) -> dict[str, int]:
    """Removes everything the user has saved. Returns how much was removed."""
    stored_keys = [
        key
        for key in (await db.execute(
            select(EstateDocument.file_url).where(EstateDocument.user_id == user_id)
        )).scalars().all()
        + (await db.execute(
            select(MemoryItem.file_url).where(MemoryItem.user_id == user_id)
        )).scalars().all()
        if key
    ]

    failed = 0
    for key in stored_keys:
        try:
            await storage_service.delete_object(key)
        except Exception as e:
            print(f"Could not delete stored file {key}: {e}")
            failed += 1
    if failed:
        raise FilesNotRemoved(failed)

    # Children before parents: drafts, then tasks, then the documents the tasks came from.
    removed: dict[str, int] = {}
    for label, model in (
        ("drafts", TaskDraft),
        ("tasks", ActionItem),
        ("documents", EstateDocument),
        ("memories", MemoryItem),
        ("profile", UserProfile),
        ("conversations", CompanionMessage),
        ("dismissedNotifications", NotificationDismissal),
    ):
        result = await db.execute(delete(model).where(model.user_id == user_id))
        removed[label] = result.rowcount or 0
    # A person's own choices about their data go too (not reported: they are settings, not content).
    await db.execute(delete(UserPreference).where(UserPreference.user_id == user_id))
    # Fair-use counters are not the person's content, so they are cleared without being reported.
    await db.execute(delete(UsageEvent).where(UsageEvent.user_id == user_id))
    await db.commit()

    removed["files"] = len(stored_keys)
    return removed
