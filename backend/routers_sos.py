"""
SOS Emergency Assistance & Notifications Router for HazardAI.

Provides:
- User SOS creation (with idempotency and rate limiting), listing, detail, and cancellation
- Admin SOS monitoring, statistics, detail, and status transitions (with audit logs)
- Lightweight polling notifications for both ADMIN and USER roles
"""

from __future__ import annotations

import secrets
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, status

from auth import get_current_active_user, require_admin
from database import get_db_connection, log_audit_event, utc_now_iso
from schemas import SOSCreateRequest, SOSStatusUpdateRequest

user_sos_router = APIRouter(tags=["SOS Emergency"])
admin_sos_router = APIRouter(prefix="/admin/sos", tags=["Admin SOS"], dependencies=[Depends(require_admin)])

# In-memory sliding-window rate limiter per user_id (e.g., max 5 new SOS per 60s)
_RATE_LIMIT_LOCK = threading.Lock()
_SOS_SUBMISSIONS: dict[int, deque[float]] = defaultdict(deque)
SOS_RATE_LIMIT_MAX = 5
SOS_RATE_LIMIT_WINDOW_SEC = 60.0

VALID_TRANSITIONS: dict[str, set[str]] = {
    "Pending": {"Acknowledged", "Responding", "Resolved", "Cancelled"},
    "Acknowledged": {"Responding", "Resolved", "Cancelled"},
    "Responding": {"Resolved", "Cancelled"},
    "Resolved": set(),
    "Cancelled": set(),
}


def _generate_sos_id() -> str:
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    token = secrets.token_hex(3).upper()
    return f"SOS-{stamp}-{token}"


def _check_rate_limit(user_id: int) -> None:
    now = time.monotonic()
    with _RATE_LIMIT_LOCK:
        dq = _SOS_SUBMISSIONS[user_id]
        while dq and (now - dq[0]) > SOS_RATE_LIMIT_WINDOW_SEC:
            dq.popleft()
        if len(dq) >= SOS_RATE_LIMIT_MAX:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many SOS submissions in a short period. Please wait a minute before submitting another request.",
            )
        dq.append(now)


def _fetch_status_history(conn: Any, sos_request_id: int) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT id, previous_status, new_status, changed_by_email, note, created_at
        FROM sos_status_history
        WHERE sos_request_id = ?
        ORDER BY created_at ASC, id ASC
        """,
        (sos_request_id,),
    ).fetchall()
    return [dict(r) for r in rows]


def _serialize_sos_row(
    row: Any,
    *,
    include_user_identity: bool = False,
    include_history: bool = False,
    conn: Any = None,
    idempotent_replay: bool = False,
) -> dict[str, Any]:
    data: dict[str, Any] = {
        "id": row["id"],
        "sos_id": row["sos_id"],
        "client_message_id": row["client_message_id"],
        "user_id": row["user_id"],
        "emergency_type": row["emergency_type"],
        "latitude": row["latitude"],
        "longitude": row["longitude"],
        "location_description": row["location_description"],
        "affected_people": row["affected_people"],
        "message": row["message"],
        "contact_info": row["contact_info"],
        "delivery_status": row["delivery_status"],
        "response_status": row["response_status"],
        "assigned_responder": row["assigned_responder"],
        "admin_notes": row["admin_notes"],
        "client_created_at": row["client_created_at"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "idempotent_replay": idempotent_replay,
        "status_history": [],
    }
    if include_user_identity:
        data["user_name"] = row["user_name"] if "user_name" in row.keys() else None
        data["user_email"] = row["user_email"] if "user_email" in row.keys() else None
    if include_history and conn is not None:
        data["status_history"] = _fetch_status_history(conn, row["id"])
    return data


def _lookup_sos(conn: Any, sos_identifier: str, with_user: bool = False) -> Any:
    base_select = """
        SELECT s.*
        {user_cols}
        FROM sos_requests s
        {user_join}
        WHERE s.sos_id = ? OR CAST(s.id AS TEXT) = ?
    """
    if with_user:
        q = base_select.format(
            user_cols=", u.full_name AS user_name, u.email AS user_email",
            user_join="LEFT JOIN users u ON u.id = s.user_id",
        )
    else:
        q = base_select.format(user_cols="", user_join="")
    return conn.execute(q, (sos_identifier, sos_identifier)).fetchone()


def _create_notification(
    conn: Any,
    *,
    recipient_role: str,
    title: str,
    message: str,
    notification_type: str,
    related_sos_id: str,
    recipient_user_id: int | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO notifications (
            recipient_user_id, recipient_role, title, message, notification_type, related_sos_id, is_read, created_at
        )
        VALUES (?, ?, ?, ?, ?, ?, 0, ?)
        """,
        (
            recipient_user_id,
            recipient_role,
            title,
            message,
            notification_type,
            related_sos_id,
            utc_now_iso(),
        ),
    )


# ============================================================
# USER SOS ENDPOINTS
# ============================================================

@user_sos_router.post("/sos/create", status_code=status.HTTP_201_CREATED)
def create_sos_request(
    payload: SOSCreateRequest,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, Any]:
    """Create a new SOS emergency request (idempotent by client_message_id)."""
    now = utc_now_iso()

    with get_db_connection() as conn:
        if payload.client_message_id:
            existing = conn.execute(
                "SELECT * FROM sos_requests WHERE client_message_id = ?",
                (payload.client_message_id,),
            ).fetchone()
            if existing is not None:
                if existing["user_id"] != current_user["id"]:
                    raise HTTPException(
                        status_code=status.HTTP_409_CONFLICT,
                        detail="Duplicate client_message_id belongs to another account.",
                    )
                return _serialize_sos_row(
                    existing,
                    include_history=True,
                    conn=conn,
                    idempotent_replay=True,
                )

    # Check rate limit only for genuinely new SOS submissions
    _check_rate_limit(current_user["id"])

    sos_id = _generate_sos_id()
    loc_desc = (payload.location_description or "").strip() or f"{payload.latitude:.5f}°N, {payload.longitude:.5f}°E"

    with get_db_connection() as conn:
        cursor = conn.execute(
            """
            INSERT INTO sos_requests (
                sos_id, client_message_id, user_id, emergency_type,
                latitude, longitude, location_description, affected_people,
                message, contact_info, delivery_status, response_status,
                client_created_at, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sos_id,
                payload.client_message_id,
                current_user["id"],
                payload.emergency_type,
                float(payload.latitude),
                float(payload.longitude),
                loc_desc,
                int(payload.affected_people),
                payload.message.strip(),
                (payload.contact_info or "").strip() or None,
                "Submitted to Server",
                "Pending",
                payload.client_created_at or now,
                now,
                now,
            ),
        )
        row_id = cursor.lastrowid

        conn.execute(
            """
            INSERT INTO sos_status_history (
                sos_request_id, previous_status, new_status, changed_by_user_id, changed_by_email, note, created_at
            )
            VALUES (?, NULL, 'Pending', ?, ?, 'SOS request submitted by user', ?)
            """,
            (row_id, current_user["id"], current_user["email"], now),
        )

        _create_notification(
            conn,
            recipient_role="ADMIN",
            title=f"New SOS: {payload.emergency_type}",
            message=f"{sos_id} from {current_user['full_name']} ({payload.affected_people} affected) at {loc_desc}",
            notification_type="sos_created",
            related_sos_id=sos_id,
        )

        created = conn.execute("SELECT * FROM sos_requests WHERE id = ?", (row_id,)).fetchone()
        result = _serialize_sos_row(created, include_history=True, conn=conn)

    log_audit_event(
        action="SOS_CREATED",
        actor_user_id=current_user["id"],
        actor_email=current_user["email"],
        target_type="sos_request",
        target_id=sos_id,
        details={"emergency_type": payload.emergency_type, "affected_people": payload.affected_people},
    )
    return result


@user_sos_router.get("/sos/my-requests")
def get_my_sos_requests(
    current_user: dict[str, Any] = Depends(get_current_active_user),
    limit: int = Query(100, ge=1, le=500),
) -> dict[str, Any]:
    """Return only the authenticated user's own SOS requests."""
    with get_db_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM sos_requests
            WHERE user_id = ?
            ORDER BY created_at DESC, id DESC
            LIMIT ?
            """,
            (current_user["id"], limit),
        ).fetchall()
        items = [_serialize_sos_row(r, include_history=True, conn=conn) for r in rows]
    return {"total": len(items), "requests": items}


@user_sos_router.get("/sos/{sos_id}")
def get_sos_detail(
    sos_id: str,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, Any]:
    """Return a single SOS request if owned by the user (or if caller is ADMIN)."""
    with get_db_connection() as conn:
        row = _lookup_sos(conn, sos_id, with_user=(current_user["role"] == "ADMIN"))
        if row is None:
            raise HTTPException(status_code=404, detail="SOS request not found.")
        if current_user["role"] != "ADMIN" and row["user_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized to view this SOS request.")
        return _serialize_sos_row(
            row,
            include_user_identity=(current_user["role"] == "ADMIN"),
            include_history=True,
            conn=conn,
        )


@user_sos_router.post("/sos/{sos_id}/cancel")
def cancel_my_sos(
    sos_id: str,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, Any]:
    """Allow a user to cancel their own eligible (Pending or Acknowledged) SOS request."""
    now = utc_now_iso()
    with get_db_connection() as conn:
        row = _lookup_sos(conn, sos_id)
        if row is None:
            raise HTTPException(status_code=404, detail="SOS request not found.")
        if row["user_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized to cancel another user's SOS request.")
        if row["response_status"] not in {"Pending", "Acknowledged"}:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot cancel SOS with status '{row['response_status']}'.",
            )

        prev = row["response_status"]
        conn.execute(
            "UPDATE sos_requests SET response_status = 'Cancelled', updated_at = ? WHERE id = ?",
            (now, row["id"]),
        )
        conn.execute(
            """
            INSERT INTO sos_status_history (
                sos_request_id, previous_status, new_status, changed_by_user_id, changed_by_email, note, created_at
            )
            VALUES (?, ?, 'Cancelled', ?, ?, 'Cancelled by requester', ?)
            """,
            (row["id"], prev, current_user["id"], current_user["email"], now),
        )
        _create_notification(
            conn,
            recipient_role="ADMIN",
            title=f"SOS Cancelled: {row['sos_id']}",
            message=f"{row['sos_id']} ({row['emergency_type']}) was cancelled by {current_user['full_name']}.",
            notification_type="sos_status_changed",
            related_sos_id=row["sos_id"],
        )
        updated = conn.execute("SELECT * FROM sos_requests WHERE id = ?", (row["id"],)).fetchone()
        result = _serialize_sos_row(updated, include_history=True, conn=conn)

    log_audit_event(
        action="SOS_CANCELLED_BY_USER",
        actor_user_id=current_user["id"],
        actor_email=current_user["email"],
        target_type="sos_request",
        target_id=row["sos_id"],
        details={"previous_status": prev},
    )
    return result


# ============================================================
# NOTIFICATIONS ENDPOINTS (POLLING)
# ============================================================

@user_sos_router.get("/notifications")
def list_notifications(
    current_user: dict[str, Any] = Depends(get_current_active_user),
    limit: int = Query(30, ge=1, le=100),
) -> dict[str, Any]:
    """List recent notifications for the authenticated user or admin."""
    with get_db_connection() as conn:
        if current_user["role"] == "ADMIN":
            rows = conn.execute(
                """
                SELECT * FROM notifications
                WHERE recipient_role = 'ADMIN' OR recipient_user_id = ?
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (current_user["id"], limit),
            ).fetchall()
            unread = conn.execute(
                """
                SELECT COUNT(*) FROM notifications
                WHERE (recipient_role = 'ADMIN' OR recipient_user_id = ?) AND is_read = 0
                """,
                (current_user["id"],),
            ).fetchone()[0]
        else:
            rows = conn.execute(
                """
                SELECT * FROM notifications
                WHERE recipient_user_id = ? AND recipient_role = 'USER'
                ORDER BY created_at DESC, id DESC
                LIMIT ?
                """,
                (current_user["id"], limit),
            ).fetchall()
            unread = conn.execute(
                """
                SELECT COUNT(*) FROM notifications
                WHERE recipient_user_id = ? AND recipient_role = 'USER' AND is_read = 0
                """,
                (current_user["id"],),
            ).fetchone()[0]

    return {
        "unread_count": int(unread),
        "notifications": [
            {
                "id": r["id"],
                "title": r["title"],
                "message": r["message"],
                "notification_type": r["notification_type"],
                "related_sos_id": r["related_sos_id"],
                "is_read": bool(r["is_read"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ],
    }


@user_sos_router.post("/notifications/{notif_id}/read")
def mark_notification_read(
    notif_id: int,
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, str]:
    with get_db_connection() as conn:
        row = conn.execute("SELECT * FROM notifications WHERE id = ?", (notif_id,)).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Notification not found.")
        if current_user["role"] == "ADMIN":
            if row["recipient_role"] != "ADMIN" and row["recipient_user_id"] != current_user["id"]:
                raise HTTPException(status_code=403, detail="Not authorized.")
        elif row["recipient_user_id"] != current_user["id"]:
            raise HTTPException(status_code=403, detail="Not authorized.")
        conn.execute("UPDATE notifications SET is_read = 1 WHERE id = ?", (notif_id,))
    return {"status": "ok"}


@user_sos_router.post("/notifications/read-all")
def mark_all_notifications_read(
    current_user: dict[str, Any] = Depends(get_current_active_user),
) -> dict[str, str]:
    with get_db_connection() as conn:
        if current_user["role"] == "ADMIN":
            conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE recipient_role = 'ADMIN' OR recipient_user_id = ?",
                (current_user["id"],),
            )
        else:
            conn.execute(
                "UPDATE notifications SET is_read = 1 WHERE recipient_user_id = ? AND recipient_role = 'USER'",
                (current_user["id"],),
            )
    return {"status": "ok"}


# ============================================================
# ADMIN SOS MONITORING ENDPOINTS
# ============================================================

@admin_sos_router.get("/statistics")
def admin_sos_statistics() -> dict[str, int]:
    """Return live SOS request counts by status."""
    with get_db_connection() as conn:
        rows = conn.execute(
            "SELECT response_status, COUNT(*) AS cnt FROM sos_requests GROUP BY response_status"
        ).fetchall()
    counts = {r["response_status"]: int(r["cnt"]) for r in rows}
    total = sum(counts.values())
    return {
        "total": total,
        "pending": counts.get("Pending", 0),
        "acknowledged": counts.get("Acknowledged", 0),
        "responding": counts.get("Responding", 0),
        "resolved": counts.get("Resolved", 0),
        "cancelled": counts.get("Cancelled", 0),
    }


@admin_sos_router.get("")
def admin_list_sos(
    status_filter: str | None = Query(None, alias="status"),
    emergency_type: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(200, ge=1, le=500),
) -> dict[str, Any]:
    """List all SOS emergency requests across all users with optional filters."""
    sql = """
        SELECT s.*, u.full_name AS user_name, u.email AS user_email
        FROM sos_requests s
        LEFT JOIN users u ON u.id = s.user_id
        WHERE 1=1
    """
    params: list[Any] = []
    if status_filter and status_filter != "ALL":
        sql += " AND s.response_status = ?"
        params.append(status_filter)
    if emergency_type and emergency_type != "ALL":
        sql += " AND s.emergency_type = ?"
        params.append(emergency_type)
    if q:
        like = f"%{q.strip()}%"
        sql += " AND (s.sos_id LIKE ? OR s.location_description LIKE ? OR s.message LIKE ? OR u.email LIKE ? OR u.full_name LIKE ?)"
        params.extend([like, like, like, like, like])

    sql += " ORDER BY s.created_at DESC, s.id DESC LIMIT ?"
    params.append(limit)

    with get_db_connection() as conn:
        rows = conn.execute(sql, params).fetchall()
        items = [
            _serialize_sos_row(r, include_user_identity=True, include_history=True, conn=conn)
            for r in rows
        ]
    return {"total": len(items), "requests": items}


@admin_sos_router.get("/{sos_id}")
def admin_get_sos_detail(sos_id: str) -> dict[str, Any]:
    """Get full SOS details including user identity and status history."""
    with get_db_connection() as conn:
        row = _lookup_sos(conn, sos_id, with_user=True)
        if row is None:
            raise HTTPException(status_code=404, detail="SOS request not found.")
        return _serialize_sos_row(row, include_user_identity=True, include_history=True, conn=conn)


@admin_sos_router.patch("/{sos_id}/status")
def admin_update_sos_status(
    sos_id: str,
    payload: SOSStatusUpdateRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    """Update SOS response status, responder, and internal notes with audit logging."""
    now = utc_now_iso()
    with get_db_connection() as conn:
        row = _lookup_sos(conn, sos_id, with_user=True)
        if row is None:
            raise HTTPException(status_code=404, detail="SOS request not found.")

        prev_status = row["response_status"]
        new_status = payload.status
        if new_status != prev_status and new_status not in VALID_TRANSITIONS.get(prev_status, set()):
            raise HTTPException(
                status_code=400,
                detail=f"Invalid status transition from '{prev_status}' to '{new_status}'.",
            )

        assigned_responder = (
            payload.assigned_responder.strip()
            if payload.assigned_responder is not None
            else row["assigned_responder"]
        )
        admin_notes = (
            payload.admin_notes.strip()
            if payload.admin_notes is not None
            else row["admin_notes"]
        )

        delivery_status = row["delivery_status"]
        if new_status == "Acknowledged":
            delivery_status = "Acknowledged by Admin"
        elif new_status in {"Responding", "Resolved", "Cancelled"}:
            delivery_status = new_status

        conn.execute(
            """
            UPDATE sos_requests
            SET response_status = ?, delivery_status = ?, assigned_responder = ?, admin_notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_status, delivery_status, assigned_responder, admin_notes, now, row["id"]),
        )

        note_text = admin_notes or f"Status updated to {new_status}"
        conn.execute(
            """
            INSERT INTO sos_status_history (
                sos_request_id, previous_status, new_status, changed_by_user_id, changed_by_email, note, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (row["id"], prev_status, new_status, admin_user["id"], admin_user["email"], note_text, now),
        )

        if row["user_id"] is not None:
            _create_notification(
                conn,
                recipient_user_id=row["user_id"],
                recipient_role="USER",
                title=f"SOS {row['sos_id']} — {new_status}",
                message=f"Your {row['emergency_type']} SOS is now {new_status}."
                + (f" Responder: {assigned_responder}." if assigned_responder else ""),
                notification_type="sos_status_changed",
                related_sos_id=row["sos_id"],
            )

        updated = _lookup_sos(conn, sos_id, with_user=True)
        result = _serialize_sos_row(updated, include_user_identity=True, include_history=True, conn=conn)

    log_audit_event(
        action="ADMIN_UPDATE_SOS_STATUS",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="sos_request",
        target_id=row["sos_id"],
        details={
            "previous_status": prev_status,
            "new_status": new_status,
            "assigned_responder": assigned_responder,
        },
    )
    return result
