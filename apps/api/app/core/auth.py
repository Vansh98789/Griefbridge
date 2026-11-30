"""
Clerk authentication
--------------------
Verifies the Clerk session token (a signed JWT) that the browser sends as
`Authorization: Bearer <token>`, and returns the Clerk user id (`sub`).

No secret is needed: the token is checked against Clerk's public JWKS, found at
the Frontend API domain that is encoded inside the publishable key.
"""

import base64
import time
import httpx
from fastapi import Header, HTTPException
from jose import jwt, JWTError
from app.core.config import settings

JWKS_TTL_SECONDS = 3600
JWKS_MIN_REFETCH_SECONDS = 30

_jwks: dict = {"keys": [], "fetched_at": 0.0}


def _issuer() -> str:
    """Derive the Clerk issuer (https://<frontend-api-domain>) from the publishable key."""
    key = settings.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
    parts = key.split("_", 2)
    if len(parts) != 3:
        raise RuntimeError("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is missing or malformed in apps/api/.env.")
    encoded = parts[2]
    encoded += "=" * (-len(encoded) % 4)
    domain = base64.b64decode(encoded).decode("utf-8").rstrip("$")
    return f"https://{domain}"


async def _get_keys(force: bool = False) -> list[dict]:
    now = time.time()
    age = now - _jwks["fetched_at"]
    if _jwks["keys"] and not force and age < JWKS_TTL_SECONDS:
        return _jwks["keys"]
    if force and age < JWKS_MIN_REFETCH_SECONDS:
        return _jwks["keys"]  # avoid hammering Clerk when given a bad token

    async with httpx.AsyncClient(timeout=10) as client:
        response = await client.get(f"{_issuer()}/.well-known/jwks.json")
        response.raise_for_status()
        _jwks["keys"] = response.json().get("keys", [])
        _jwks["fetched_at"] = now
    return _jwks["keys"]


def _unauthorized(detail: str = "Invalid or missing authentication token.") -> HTTPException:
    return HTTPException(
        status_code=401,
        detail=detail,
        headers={"WWW-Authenticate": "Bearer"},
    )


async def get_current_user_id(authorization: str | None = Header(default=None)) -> str:
    """FastAPI dependency: returns the authenticated Clerk user id or raises 401."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise _unauthorized()
    token = authorization.split(" ", 1)[1].strip()

    try:
        kid = jwt.get_unverified_header(token).get("kid")
    except JWTError:
        raise _unauthorized()

    try:
        keys = await _get_keys()
        key = next((k for k in keys if k.get("kid") == kid), None)
        if key is None:  # keys may have rotated
            keys = await _get_keys(force=True)
            key = next((k for k in keys if k.get("kid") == kid), None)
    except Exception as e:
        print(f"Auth: could not load Clerk signing keys: {e}")
        raise HTTPException(status_code=503, detail="Authentication service unavailable.")

    if key is None:
        raise _unauthorized()

    try:
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            issuer=_issuer(),
            options={"verify_aud": False, "leeway": 10},
        )
    except JWTError:
        raise _unauthorized()

    # Clerk sets `azp` to the origin that requested the token; reject unexpected origins.
    allowed_origins = {settings.FRONTEND_URL, "http://localhost:3000"}
    azp = claims.get("azp")
    if azp and azp not in allowed_origins:
        raise _unauthorized()

    user_id = claims.get("sub")
    if not user_id:
        raise _unauthorized()
    return user_id
