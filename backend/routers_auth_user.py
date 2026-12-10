"""
Authentication, User Profile, and User-Scoped History API Router.
"""

from __future__ import annotations

import json
import re
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from auth import (
    create_access_token,
    get_current_active_user,
    get_optional_current_user,
    get_user_by_email,
    get_user_by_id,
    hash_password,
    row_to_user_dict,
    verify_password,
)
from database import get_db_connection, log_audit_event, utc_now_iso
from schemas import (
    AuthTokenResponse,
    ChangePasswordRequest,
    LoginRequest,
    RegisterRequest,
    UpdateProfileRequest,
    UserProfileOut,
)

router = APIRouter(tags=["Authentication & User"])

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


@router.post("/auth/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest) -> AuthTokenResponse:
    """Register a new standard USER account. Admin self-registration is strictly forbidden."""
    email = payload.email.strip().lower()
    if not EMAIL_REGEX.match(email):
        raise HTTPException(status_code=422, detail="Please provide a valid email address.")

    with get_db_connection() as conn:
        reg_setting = conn.execute(
            "SELECT value FROM system_settings WHERE key = 'allow_user_registration'"
        ).fetchone()
        if reg_setting and reg_setting["value"].lower() == "false":
            raise HTTPException(
                status_code=403,
                detail="New user registration is currently disabled by an administrator.",
            )

        existing = conn.execute("SELECT id FROM users WHERE lower(email) = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")

        now = utc_now_iso()
        cur = conn.execute(
            """
            INSERT INTO users (full_name, email, password_hash, role, is_active, phone, state, created_at, updated_at, last_login_at)
            VALUES (?, ?, ?, 'USER', 1, ?, ?, ?, ?, ?)
            """,
            (
                payload.full_name.strip(),
                email,
                hash_password(payload.password),
                payload.phone.strip() if payload.phone else None,
                payload.state.strip() if payload.state else None,
                now,
                now,
                now,
            ),
        )
        user_id = cur.lastrowid

    user = get_user_by_id(int(user_id))
    assert user is not None
    log_audit_event(
        action="USER_REGISTERED",
        actor_user_id=user["id"],
        actor_email=user["email"],
        target_type="user",
        target_id=user["id"],
        details={"role": "USER"},
    )
    token = create_access_token(user["id"], user["email"], user["role"])
    return AuthTokenResponse(access_token=token, user=UserProfileOut(**user))


@router.post("/auth/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest) -> AuthTokenResponse:
    """Authenticate an existing USER or ADMIN account."""
    row = get_user_by_email(payload.email)
    if not row or not verify_password(payload.password, row["password_hash"]):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not bool(row["is_active"]):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is deactivated. Contact an administrator.",
        )

    now = utc_now_iso()
    with get_db_connection() as conn:
        conn.execute("UPDATE users SET last_login_at = ?, updated_at = ? WHERE id = ?", (now, now, row["id"]))

    user = get_user_by_id(int(row["id"]))
    assert user is not None
    log_audit_event(
        action="USER_LOGIN",
        actor_user_id=user["id"],
        actor_email=user["email"],
        target_type="user",
        target_id=user["id"],
        details={"role": user["role"]},
    )
    token = create_access_token(user["id"], user["email"], user["role"])
    return AuthTokenResponse(access_token=token, user=UserProfileOut(**user))


@router.post("/auth/logout")
def logout(current_user: dict[str, Any] | None = Depends(get_optional_current_user)) -> dict[str, str]:
    """Record logout event; client discards the bearer token."""
    if current_user:
        log_audit_event(
            action="USER_LOGOUT",
            actor_user_id=current_user["id"],
            actor_email=current_user["email"],
            target_type="user",
            target_id=current_user["id"],
        )
    return {"status": "ok", "message": "Logged out successfully."}


@router.get("/auth/me", response_model=UserProfileOut)
def get_me(current_user: dict[str, Any] = Depends(get_current_active_user)) -> UserProfileOut:
    return UserProfileOut(**current_user)


@router.put("/auth/profile", response_model=UserProfileOut)
def update_profile(
    payload: UpdateProfileRequest,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> UserProfileOut:
    """Allow authenticated user to update their own permitted personal details."""
    now = utc_now_iso()
    with get_db_connection() as conn:
        conn.execute(
            """
            UPDATE users
            SET full_name = ?, phone = ?, state = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.full_name.strip(),
                payload.phone.strip() if payload.phone else None,
                payload.state.strip() if payload.state else None,
                now,
                current_user["id"],
            ),
        )

    updated = get_user_by_id(current_user["id"])
    assert updated is not None
    log_audit_event(
        action="USER_PROFILE_UPDATED",
        actor_user_id=updated["id"],
        actor_email=updated["email"],
        target_type="user",
        target_id=updated["id"],
    )
    return UserProfileOut(**updated)


@router.post("/auth/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, str]:
    """Allow authenticated user to change their own password."""
    row = get_user_by_email(current_user["email"])
    if not row or not verify_password(payload.current_password, row["password_hash"]):
        raise HTTPException(status_code=400, detail="Current password is incorrect.")

    now = utc_now_iso()
    with get_db_connection() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?",
            (hash_password(payload.new_password), now, current_user["id"]),
        )

    log_audit_event(
        action="USER_PASSWORD_CHANGED",
        actor_user_id=current_user["id"],
        actor_email=current_user["email"],
        target_type="user",
        target_id=current_user["id"],
    )
    return {"status": "ok", "message": "Password updated successfully."}


@router.get("/user/predictions")
def get_my_predictions(
    hazard_type: str | None = Query(None),
    risk_level: str | None = Query(None),
    limit: int = Query(100, ge=1, le=500),
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, Any]:
    """Return prediction history belonging strictly to the authenticated user."""
    query = """
        SELECT id, hazard_type, latitude, longitude, location_name, probability, risk_level,
               input_params_json, within_validated_domain, created_at
        FROM prediction_history
        WHERE user_id = ?
    """
    params: list[Any] = [current_user["id"]]

    if hazard_type in ("wildfire", "landslide"):
        query += " AND hazard_type = ?"
        params.append(hazard_type)
    if risk_level:
        query += " AND risk_level = ?"
        params.append(risk_level)

    query += " ORDER BY created_at DESC LIMIT ?"
    params.append(limit)

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    items = [
        {
            "id": r["id"],
            "hazard_type": r["hazard_type"],
            "latitude": r["latitude"],
            "longitude": r["longitude"],
            "location_name": r["location_name"],
            "probability": r["probability"],
            "risk_level": r["risk_level"],
            "input_params": json.loads(r["input_params_json"]) if r["input_params_json"] else {},
            "within_validated_domain": bool(r["within_validated_domain"]),
            "created_at": r["created_at"],
        }
        for r in rows
    ]
    return {"status": "ok", "total": len(items), "items": items}


@router.get("/user/routes")
def get_my_routes(
    limit: int = Query(100, ge=1, le=500),
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, Any]:
    """Return evacuation route searches belonging strictly to the authenticated user."""
    with get_db_connection() as conn:
        rows = conn.execute(
            """
            SELECT id, start_latitude, start_longitude, end_latitude, end_longitude,
                   origin_label, destination_label, route_name, distance_km, duration_minutes,
                   overall_hazard_risk, overall_risk_level, routing_provider, alternatives_count,
                   status, created_at
            FROM route_history
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (current_user["id"], limit),
        ).fetchall()

    items = [dict(r) for r in rows]
    return {"status": "ok", "total": len(items), "items": items}


@router.get("/safe-zones")
def list_active_safe_zones(state: str | None = Query(None)) -> dict[str, Any]:
    """Return active verified safe zones and shelters managed by administrators."""
    query = "SELECT * FROM safe_zones WHERE is_active = 1"
    params: list[Any] = []
    if state:
        query += " AND lower(state) = lower(?)"
        params.append(state.strip())
    query += " ORDER BY state ASC, name ASC"

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()
    return {"status": "ok", "total": len(rows), "items": [dict(r) for r in rows]}
