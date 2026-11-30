import base64
import time

import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
from jose import jwt
from jose.backends import RSAKey

from app.core import auth
from app.core.config import settings

DOMAIN = "test-app.clerk.accounts.dev"
ISSUER = f"https://{DOMAIN}"


@pytest.fixture
def signing(monkeypatch):
    """A local key pair standing in for Clerk's, plus a helper that signs tokens."""
    monkeypatch.setattr(
        settings, "NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY",
        "pk_test_" + base64.b64encode(f"{DOMAIN}$".encode()).decode(),
    )
    private = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_pem = private.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    public_pem = private.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    )
    jwk = {k: (v.decode() if isinstance(v, bytes) else v) for k, v in RSAKey(public_pem, "RS256").to_dict().items()}
    jwk.update({"kid": "k1", "use": "sig"})

    async def fake_keys(force=False):
        return [jwk]

    monkeypatch.setattr(auth, "_get_keys", fake_keys)

    def sign(**overrides):
        claims = {"sub": "user_123", "iss": ISSUER, "exp": int(time.time()) + 300,
                  "azp": "http://localhost:3000"}
        claims.update(overrides)
        return "Bearer " + jwt.encode(claims, private_pem, algorithm="RS256", headers={"kid": "k1"})

    return sign


def test_issuer_is_derived_from_the_publishable_key(signing):
    assert auth._issuer() == ISSUER


async def test_valid_token_returns_the_user_id(signing):
    assert await auth.get_current_user_id(signing()) == "user_123"


@pytest.mark.parametrize("header", [None, "", "Bearer abc", "Basic abc", "Bearer"])
async def test_missing_or_garbage_tokens_are_rejected(signing, header):
    with pytest.raises(HTTPException) as error:
        await auth.get_current_user_id(header)
    assert error.value.status_code == 401


@pytest.mark.parametrize(
    "overrides",
    [
        {"exp": int(time.time()) - 600},
        {"iss": "https://evil.example"},
        {"azp": "https://evil.example"},
        {"sub": ""},
    ],
    ids=["expired", "wrong-issuer", "wrong-origin", "no-user"],
)
async def test_bad_claims_are_rejected(signing, overrides):
    with pytest.raises(HTTPException) as error:
        await auth.get_current_user_id(signing(**overrides))
    assert error.value.status_code == 401


async def test_token_signed_by_an_unknown_key_is_rejected(signing):
    other = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pem = other.private_bytes(
        serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()
    ).decode()
    forged = "Bearer " + jwt.encode(
        {"sub": "user_123", "iss": ISSUER, "exp": int(time.time()) + 300}, pem,
        algorithm="RS256", headers={"kid": "k1"},
    )
    with pytest.raises(HTTPException) as error:
        await auth.get_current_user_id(forged)
    assert error.value.status_code == 401
