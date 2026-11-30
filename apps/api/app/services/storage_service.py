"""
Storage Service
---------------
Stores uploaded files in a PRIVATE Cloudflare R2 bucket (S3-compatible, free tier) and hands
out short-lived signed links for viewing them. Wills, policies and family photos are never
served from a public URL.

Optional: if the R2_* settings are empty, nothing is stored and previews are unavailable.
The database keeps only the object key (in the `file_url` column).
"""

import asyncio
from typing import Optional
import boto3
from botocore.config import Config
from app.core.config import settings

SIGNED_URL_SECONDS = 3600

_client = None


def is_configured() -> bool:
    return bool(
        settings.R2_ACCOUNT_ID
        and settings.R2_ACCESS_KEY_ID
        and settings.R2_SECRET_ACCESS_KEY
        and settings.R2_BUCKET_NAME
    )


def _get_client():
    global _client
    if _client is None:
        _client = boto3.client(
            "s3",
            endpoint_url=f"https://{settings.R2_ACCOUNT_ID}.r2.cloudflarestorage.com",
            aws_access_key_id=settings.R2_ACCESS_KEY_ID,
            aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
            region_name="auto",
            config=Config(signature_version="s3v4"),
        )
    return _client


async def upload_bytes(key: str, data: bytes, content_type: Optional[str] = None) -> None:
    """Upload a file to the bucket. boto3 is blocking, so it runs in a worker thread."""
    extra = {"ContentType": content_type} if content_type else {}

    def _put() -> None:
        _get_client().put_object(Bucket=settings.R2_BUCKET_NAME, Key=key, Body=data, **extra)

    await asyncio.to_thread(_put)


async def delete_object(stored_value: Optional[str]) -> None:
    """Delete a stored file. Does nothing for empty values, legacy URLs, or if storage is off."""
    if not stored_value or stored_value.startswith(("http://", "https://")) or not is_configured():
        return

    def _delete() -> None:
        _get_client().delete_object(Bucket=settings.R2_BUCKET_NAME, Key=stored_value)

    await asyncio.to_thread(_delete)


def signed_url(stored_value: Optional[str]) -> Optional[str]:
    """Turn a stored object key into a temporary viewing link.

    Returns None when there is nothing stored or storage is not configured. A value that is
    already a full URL (legacy rows) is returned unchanged.
    """
    if not stored_value:
        return None
    if stored_value.startswith(("http://", "https://")):
        return stored_value
    if not is_configured():
        return None
    return _get_client().generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.R2_BUCKET_NAME, "Key": stored_value},
        ExpiresIn=SIGNED_URL_SECONDS,
    )
