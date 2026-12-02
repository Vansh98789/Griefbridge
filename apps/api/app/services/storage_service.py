"""
Storage Service
---------------
Keeps the original uploaded files, privately, and hands out short-lived signed links for viewing
them. Wills, policies and family photos are never served from a public, permanent URL.

Where files go:
  * R2: a PRIVATE Cloudflare R2 bucket (S3-compatible, free tier), when the R2_* settings are set.
    Links are R2's own presigned URLs.
  * Local disk: otherwise, if LOCAL_STORAGE_ENABLED (the default), under apps/api/uploads. Links
    point at this API (`/api/files/...`) and carry an expiry time and an HMAC signature, the same
    idea as a presigned URL, so an <img> or <audio> tag can load them without a sign-in header.
  * Nowhere: if both are off. Nothing is kept and previews are unavailable.

The database keeps only the object key (in the `file_url` column), never a full link.
"""

import asyncio
import hashlib
import hmac
import os
import secrets
import time
from pathlib import Path
from typing import Optional
from urllib.parse import quote, urlencode

import boto3
from botocore.config import Config

from app.core.config import settings

SIGNED_URL_SECONDS = 3600

_client = None
# Used when FILE_LINK_SECRET isn't set: links then only survive until the API restarts.
_fallback_secret = secrets.token_bytes(32)


# ---------- which store ----------
def _r2_configured() -> bool:
    return bool(
        settings.R2_ACCOUNT_ID
        and settings.R2_ACCESS_KEY_ID
        and settings.R2_SECRET_ACCESS_KEY
        and settings.R2_BUCKET_NAME
    )


def backend() -> Optional[str]:
    """"r2", "local", or None when nothing is kept."""
    if _r2_configured():
        return "r2"
    if settings.LOCAL_STORAGE_ENABLED:
        return "local"
    return None


def is_configured() -> bool:
    """True when uploaded originals are kept somewhere."""
    return backend() is not None


# ---------- R2 ----------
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


# ---------- local disk ----------
def _local_root() -> Path:
    root = Path(settings.LOCAL_STORAGE_DIR)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[2] / root  # relative to apps/api
    return root.resolve()


def local_path(key: str) -> Optional[Path]:
    """The file for `key` inside the storage folder, or None if the key tries to leave it."""
    if not key or key.startswith(("/", "\\")) or "\x00" in key:
        return None
    root = _local_root()
    path = (root / key).resolve()
    return path if path.is_relative_to(root) and path != root else None


def _secret() -> bytes:
    return settings.FILE_LINK_SECRET.encode() if settings.FILE_LINK_SECRET else _fallback_secret


def _signature(key: str, expires: int) -> str:
    return hmac.new(_secret(), f"{key}\n{expires}".encode(), hashlib.sha256).hexdigest()


def verify_link(key: str, expires: str, signature: str, now: Optional[float] = None) -> bool:
    """True if a local file link is genuine and hasn't expired."""
    try:
        expires_at = int(expires)
    except (TypeError, ValueError):
        return False
    if expires_at < (now if now is not None else time.time()):
        return False
    return hmac.compare_digest(_signature(key, expires_at), signature or "")


def _local_link(key: str) -> str:
    expires = int(time.time()) + SIGNED_URL_SECONDS
    query = urlencode({"expires": expires, "sig": _signature(key, expires)})
    return f"{settings.API_PUBLIC_URL.rstrip('/')}/api/files/{quote(key)}?{query}"


# ---------- the interface the routers use ----------
async def upload_bytes(key: str, data: bytes, content_type: Optional[str] = None) -> None:
    """Keep a file. boto3 and disk writes block, so they run in a worker thread."""
    store = backend()
    if store == "r2":
        extra = {"ContentType": content_type} if content_type else {}

        def _put() -> None:
            _get_client().put_object(Bucket=settings.R2_BUCKET_NAME, Key=key, Body=data, **extra)

        await asyncio.to_thread(_put)
    elif store == "local":
        path = local_path(key)
        if path is None:
            raise ValueError("Unsafe storage key.")

        def _write() -> None:
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_name(path.name + ".part")
            temporary.write_bytes(data)
            os.replace(temporary, path)  # never leave a half-written file under the real name

        await asyncio.to_thread(_write)
    else:
        raise RuntimeError("File storage is switched off.")


async def delete_object(stored_value: Optional[str]) -> None:
    """Delete a stored file. Does nothing for empty values, legacy URLs, or if storage is off."""
    if not stored_value or stored_value.startswith(("http://", "https://")):
        return
    store = backend()
    if store == "r2":

        def _delete() -> None:
            _get_client().delete_object(Bucket=settings.R2_BUCKET_NAME, Key=stored_value)

        await asyncio.to_thread(_delete)
    elif store == "local":
        path = local_path(stored_value)
        if path is not None:
            await asyncio.to_thread(path.unlink, True)  # missing_ok: deleting twice is fine


def signed_url(stored_value: Optional[str]) -> Optional[str]:
    """Turn a stored object key into a temporary viewing link.

    Returns None when there is nothing stored or storage is off. A value that is already a full URL
    (legacy rows) is returned unchanged.
    """
    if not stored_value:
        return None
    if stored_value.startswith(("http://", "https://")):
        return stored_value
    store = backend()
    if store == "r2":
        return _get_client().generate_presigned_url(
            "get_object",
            Params={"Bucket": settings.R2_BUCKET_NAME, "Key": stored_value},
            ExpiresIn=SIGNED_URL_SECONDS,
        )
    if store == "local":
        path = local_path(stored_value)
        return _local_link(stored_value) if path is not None and path.is_file() else None
    return None
