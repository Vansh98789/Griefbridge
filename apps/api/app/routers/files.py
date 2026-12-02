"""
Files Router
------------
Serves originals kept on local disk (when R2 isn't set up), through the signed links that
storage_service.signed_url() hands out.

There is no sign-in header here on purpose: an <img>, <audio> or <video> tag can't send one. Access
comes from the link instead. Each link names one file, expires after an hour, and carries an HMAC
signature only this API can make, the same model as an R2 or S3 presigned URL.
"""
import mimetypes

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import FileResponse

from app.services import storage_service

router = APIRouter(prefix="/api/files", tags=["files"])


@router.get("/{key:path}")
async def get_file(key: str, expires: str = Query(...), sig: str = Query(...)):
    # The same answer for a bad link, an expired one and a missing file: nothing to learn from it.
    not_found = HTTPException(status_code=404, detail="This link has expired or doesn't exist.")
    if storage_service.backend() != "local" or not storage_service.verify_link(key, expires, sig):
        raise not_found
    path = storage_service.local_path(key)
    if path is None or not path.is_file():
        raise not_found
    media_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return FileResponse(
        path,
        media_type=media_type,
        headers={
            # Personal files: the browser may keep them briefly, shared caches must not.
            "Cache-Control": "private, max-age=3600",
            "X-Content-Type-Options": "nosniff",
            # Shown in the page, never offered as a file someone else's site could embed or run.
            "Content-Security-Policy": "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
            "Cross-Origin-Resource-Policy": "cross-origin",
        },
    )
