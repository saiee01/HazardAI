"""
Authentication, Password Hashing, and Role-Based Access Control (RBAC) for HazardAI.

Supports:
- PBKDF2-HMAC-SHA256 salted password hashing (Python stdlib)
- Signed HMAC-SHA256 bearer tokens with expiration
- Two roles: USER and ADMIN
- FastAPI dependencies:
    - get_optional_current_user (allows anonymous/legacy callers while attributing authenticated calls)
    - get_current_active_user (requires valid active user)
    - require_admin (requires active ADMIN user)
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from typing import Any

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database import get_db_connection, log_audit_event, utc_now_iso

logger = logging.getLogger(__name__)

TOKEN_TTL_SECONDS = 24 * 3600  # 24 hours
PBKDF2_ITERATIONS = 120_000

_EPHEMERAL_FALLBACK_SECRET = secrets.token_hex(32)
_bearer_scheme = HTTPBearer(auto_error=False)


def _get_signing_secret() -> bytes:
    secret = os.environ.get("HAZARDAI_AUTH_SECRET") or _EPHEMERAL_FALLBACK_SECRET
    return secret.encode("utf-8")


def hash_password(password: str) -> str:
    """Hash a plaintext password using PBKDF2-HMAC-SHA256 with a 16-byte random salt."""
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"{salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Verify a plaintext password against a stored 'salt$digest' hash."""
    try:
        salt_hex, digest_hex = stored_hash.split("$", 1)
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(digest_hex)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    padding = "=" * ((4 - len(text) % 4) % 4)
    return base64.urlsafe_b64decode(text + padding)


def create_access_token(user_id: int, email: str, role: str, ttl_seconds: int = TOKEN_TTL_SECONDS) -> str:
    """Create a signed HMAC-SHA256 access token."""
    now = int(time.time())
    payload = {
        "sub": user_id,
        "email": email,
        "role": role,
        "iat": now,
        "exp": now + ttl_seconds,
    }
    payload_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
    return f"{payload_b64}.{_b64url_encode(sig)}"


def decode_access_token(token: str) -> dict[str, Any] | None:
    """Verify signature & expiration of a token, returning payload or None."""
    try:
        payload_b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(_get_signing_secret(), payload_b64.encode("ascii"), hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def row_to_user_dict(row: Any) -> dict[str, Any]:
    return {
        "id": row["id"],
        "full_name": row["full_name"],
        "email": row["email"],
        "role": row["role"],
        "is_active": bool(row["is_active"]),
        "phone": row["phone"],
        "state": row["state"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "last_login_at": row["last_login_at"],
    }


def get_user_by_id(user_id: int) -> dict[str, Any] | None:
    with get_db_connection() as conn:
        row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
        return row_to_user_dict(row) if row else None


def get_user_by_email(email: str) -> Any | None:
    with get_db_connection() as conn:
        return conn.execute("SELECT * FROM users WHERE lower(email) = lower(?)", (email.strip(),)).fetchone()


def ensure_seed_admin() -> None:
    """
    Create an initial ADMIN account if no admin exists in the database.
    Reads HAZARDAI_ADMIN_EMAIL and HAZARDAI_ADMIN_PASSWORD if set,
    otherwise uses a local bootstrap admin account for initial setup.
    """
    admin_email = os.environ.get("HAZARDAI_ADMIN_EMAIL", "admin@hazardai.in").strip().lower()
    admin_password = os.environ.get("HAZARDAI_ADMIN_PASSWORD", "Admin@12345")
    created = False

    with get_db_connection() as conn:
        existing_admin = conn.execute("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1").fetchone()
        if existing_admin:
            return

        now = utc_now_iso()
        conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, is_active, state, created_at, updated_at)
            VALUES (?, ?, ?, 'ADMIN', 1, 'All India', ?, ?)
            """,
            ("HazardAI Administrator", admin_email, hash_password(admin_password), now, now),
        )
        created = True

    if created:
        log_audit_event(
            action="SYSTEM_ADMIN_SEEDED",
            actor_email=admin_email,
            target_type="user",
            details={"note": "Initial administrator account initialized"},
        )
        logger.info("Seeded initial ADMIN account: %s", admin_email)


def get_optional_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> dict[str, Any] | None:
    """Return authenticated active user if a valid Bearer token is provided, else None."""
    if credentials is None or not credentials.credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload:
        return None
    user = get_user_by_id(int(payload["sub"]))
    if not user or not user["is_active"]:
        return None
    return user


def get_current_active_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer_scheme),
) -> dict[str, Any]:
    """Require a valid Bearer token belonging to an active user."""
    if credentials is None or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired authentication token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user = get_user_by_id(int(payload["sub"]))
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    if not user["is_active"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been deactivated. Contact an administrator.",
        )
    return user


def require_admin(current_user: dict[str, Any] = Depends(get_current_active_user)) -> dict[str, Any]:
    """Require an active user with the ADMIN role."""
    if current_user.get("role") != "ADMIN":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator privileges are required to access this resource.",
        )
    return current_user
