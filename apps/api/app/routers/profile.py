"""
Profile Router
--------------
Stores who the user lost, so the companion, memorial chat and later features can speak about
them by name. Everything is optional: nobody is forced to share anything.
"""

import unicodedata
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import get_current_user_id
from app.core.database import get_db
from app.models.profile import UserProfile
from app.services.deadlines import refresh_suggested_due_dates

router = APIRouter(prefix="/api/profile", tags=["profile"])

Relationship = Literal["parent", "spouse", "child", "sibling", "grandparent", "friend", "other"]
EARLIEST_DATE = date(1900, 1, 1)


def clean_name(value: Optional[str]) -> Optional[str]:
    """Collapse whitespace and drop control characters, so a name can never carry line breaks
    or hidden characters into an AI prompt. An empty result becomes None."""
    if value is None:
        return None
    printable = "".join(ch for ch in value if unicodedata.category(ch)[0] != "C" or ch in " \t\n")
    cleaned = " ".join(printable.split())
    return cleaned or None


class ProfileIn(BaseModel):
    lovedOneName: Optional[str] = Field(default=None, max_length=80)
    relationship: Optional[Relationship] = None
    dateOfPassing: Optional[date] = None

    @field_validator("lovedOneName")
    @classmethod
    def _name(cls, value: Optional[str]) -> Optional[str]:
        return clean_name(value)

    @field_validator("dateOfPassing")
    @classmethod
    def _date(cls, value: Optional[date]) -> Optional[date]:
        if value is not None and not (EARLIEST_DATE <= value <= date.today()):
            raise ValueError("The date can't be in the future or before 1900.")
        return value


def _to_dict(profile: UserProfile) -> dict:
    return {
        "lovedOneName": profile.loved_one_name,
        "relationship": profile.relationship,
        "dateOfPassing": profile.date_of_passing.isoformat() if profile.date_of_passing else None,
    }


@router.get("")
async def get_profile(
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """The user's profile, or null if they haven't filled it in yet."""
    result = await db.execute(select(UserProfile).where(UserProfile.user_id == user_id))
    profile = result.scalar_one_or_none()
    return {"profile": _to_dict(profile) if profile else None}


@router.put("")
async def save_profile(
    body: ProfileIn,
    user_id: str = Depends(get_current_user_id),
    db: AsyncSession = Depends(get_db),
):
    """Create or replace the user's profile."""
    result = await db.execute(select(UserProfile).where(UserProfile.user_id == user_id))
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = UserProfile(user_id=user_id)
        db.add(profile)

    profile.loved_one_name = body.lovedOneName
    profile.relationship = body.relationship
    profile.date_of_passing = body.dateOfPassing

    # Suggested due dates follow the date of passing. Dates the user set, or that a document
    # states, are left alone.
    await refresh_suggested_due_dates(db, user_id, body.dateOfPassing)
    await db.commit()
    return {"profile": _to_dict(profile)}
