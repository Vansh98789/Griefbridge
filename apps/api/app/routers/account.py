"""
Account Router
--------------
The user's control over their own data: take a copy of everything, or remove everything.
"""

from datetime import date

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.services.account_service import FilesNotRemoved, delete_user_data, export_user_data

router = APIRouter(prefix="/api/account", tags=["account"])

# Typed word the caller must send to remove everything. It stops a stray request from erasing a
# person's memories, and the page asks the user to type the same word.
DELETE_CONFIRMATION = "DELETE"


class DeleteEverything(BaseModel):
    confirm: str


@router.get("/export")
async def export_data(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Everything saved about the user, as a file to download."""
    data = await export_user_data(db, user_id)
    return JSONResponse(
        content=data,
        headers={
            "Content-Disposition": f'attachment; filename="griefbridge-export-{date.today().isoformat()}.json"',
            # This is personal data: never let a browser or proxy keep a copy.
            "Cache-Control": "no-store",
        },
    )


@router.post("/delete")
async def delete_everything(
    body: DeleteEverything,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Permanently remove every document, memory, task, draft and detail the user has saved."""
    if body.confirm != DELETE_CONFIRMATION:
        raise HTTPException(
            status_code=400,
            detail=f"To confirm, send {DELETE_CONFIRMATION} exactly as written.",
        )
    try:
        removed = await delete_user_data(db, user_id)
    except FilesNotRemoved:
        raise HTTPException(
            status_code=502,
            detail=(
                "We couldn't remove some of your files just now, so nothing has been deleted. "
                "Please try again in a moment."
            ),
        )
    return {"success": True, "removed": removed}
