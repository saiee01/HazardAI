"""
Admin-Only API Router for HazardAI.

All endpoints in this router enforce `Depends(require_admin)`.
All statistics come from live SQLite records, model metadata files, or system checks.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query

from auth import get_user_by_id, require_admin, row_to_user_dict
from database import get_db_connection, log_audit_event, utc_now_iso
from schemas import (
    SafeZoneCreate,
    SafeZoneUpdate,
    SystemSettingsUpdateRequest,
    UpdateUserRoleRequest,
    UpdateUserStatusRequest,
)

router = APIRouter(prefix="/admin", tags=["Admin"], dependencies=[Depends(require_admin)])

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _read_json_if_exists(path: Path) -> dict[str, Any] | None:
    if not path.exists():
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None


@router.get("/dashboard")
def admin_dashboard() -> dict[str, Any]:
    """Return live system-wide counts and recent administrative/system activity."""
    with get_db_connection() as conn:
        total_users = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        active_users = conn.execute("SELECT COUNT(*) FROM users WHERE is_active = 1").fetchone()[0]
        total_wf = conn.execute("SELECT COUNT(*) FROM prediction_history WHERE hazard_type = 'wildfire'").fetchone()[0]
        total_ls = conn.execute("SELECT COUNT(*) FROM prediction_history WHERE hazard_type = 'landslide'").fetchone()[0]
        total_preds = conn.execute("SELECT COUNT(*) FROM prediction_history").fetchone()[0]
        high_risk_preds = conn.execute(
            "SELECT COUNT(*) FROM prediction_history WHERE risk_level IN ('High', 'Very High')"
        ).fetchone()[0]
        total_routes = conn.execute("SELECT COUNT(*) FROM route_history").fetchone()[0]
        active_safe_zones = conn.execute("SELECT COUNT(*) FROM safe_zones WHERE is_active = 1").fetchone()[0]

        recent_audit = conn.execute(
            """
            SELECT id, actor_user_id, actor_email, action, target_type, target_id, details_json, created_at
            FROM audit_logs
            ORDER BY created_at DESC
            LIMIT 12
            """
        ).fetchall()

    return {
        "status": "ok",
        "stats": {
            "total_users": total_users,
            "active_users": active_users,
            "total_wildfire_predictions": total_wf,
            "total_landslide_predictions": total_ls,
            "total_predictions": total_preds,
            "total_evacuation_routes": total_routes,
            "high_risk_predictions": high_risk_preds,
            "active_safe_zones": active_safe_zones,
        },
        "recent_activity": [
            {
                "id": r["id"],
                "actor_email": r["actor_email"],
                "action": r["action"],
                "target_type": r["target_type"],
                "target_id": r["target_id"],
                "details": json.loads(r["details_json"]) if r["details_json"] else None,
                "created_at": r["created_at"],
            }
            for r in recent_audit
        ],
    }


@router.get("/users")
def list_users(
    q: str | None = Query(None),
    role: str | None = Query(None),
    is_active: bool | None = Query(None),
) -> dict[str, Any]:
    """List registered users with search and role/status filters."""
    query = "SELECT * FROM users WHERE 1=1"
    params: list[Any] = []

    if q:
        like = f"%{q.strip()}%"
        query += " AND (lower(full_name) LIKE lower(?) OR lower(email) LIKE lower(?) OR lower(coalesce(state, '')) LIKE lower(?))"
        params.extend([like, like, like])
    if role in ("USER", "ADMIN"):
        query += " AND role = ?"
        params.append(role)
    if is_active is not None:
        query += " AND is_active = ?"
        params.append(1 if is_active else 0)

    query += " ORDER BY created_at DESC"

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    users = [row_to_user_dict(r) for r in rows]
    return {"status": "ok", "total": len(users), "items": users}


@router.patch("/users/{user_id}/status")
def update_user_status(
    user_id: int,
    payload: UpdateUserStatusRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    if user_id == admin_user["id"] and not payload.is_active:
        raise HTTPException(status_code=400, detail="Administrators cannot deactivate their own account.")

    target = get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    with get_db_connection() as conn:
        conn.execute(
            "UPDATE users SET is_active = ?, updated_at = ? WHERE id = ?",
            (1 if payload.is_active else 0, utc_now_iso(), user_id),
        )

    updated = get_user_by_id(user_id)
    log_audit_event(
        action="ADMIN_USER_STATUS_UPDATED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="user",
        target_id=user_id,
        details={"target_email": target["email"], "is_active": payload.is_active},
    )
    return {"status": "ok", "user": updated}


@router.patch("/users/{user_id}/role")
def update_user_role(
    user_id: int,
    payload: UpdateUserRoleRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    if user_id == admin_user["id"] and payload.role != "ADMIN":
        raise HTTPException(status_code=400, detail="Administrators cannot demote their own account.")

    target = get_user_by_id(user_id)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")

    with get_db_connection() as conn:
        conn.execute(
            "UPDATE users SET role = ?, updated_at = ? WHERE id = ?",
            (payload.role, utc_now_iso(), user_id),
        )

    updated = get_user_by_id(user_id)
    log_audit_event(
        action="ADMIN_USER_ROLE_UPDATED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="user",
        target_id=user_id,
        details={"target_email": target["email"], "previous_role": target["role"], "new_role": payload.role},
    )
    return {"status": "ok", "user": updated}


@router.get("/predictions")
def list_all_predictions(
    hazard_type: str | None = Query(None),
    risk_level: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(200, ge=1, le=1000),
) -> dict[str, Any]:
    """Return wildfire and landslide predictions across all users."""
    query = """
        SELECT p.id, p.user_id, u.email AS user_email, u.full_name AS user_name,
               p.hazard_type, p.latitude, p.longitude, p.location_name,
               p.probability, p.risk_level, p.input_params_json,
               p.within_validated_domain, p.created_at
        FROM prediction_history p
        LEFT JOIN users u ON u.id = p.user_id
        WHERE 1=1
    """
    params: list[Any] = []

    if hazard_type in ("wildfire", "landslide"):
        query += " AND p.hazard_type = ?"
        params.append(hazard_type)
    if risk_level:
        query += " AND p.risk_level = ?"
        params.append(risk_level)
    if q:
        like = f"%{q.strip()}%"
        query += " AND (lower(coalesce(u.email, '')) LIKE lower(?) OR lower(coalesce(u.full_name, '')) LIKE lower(?) OR lower(coalesce(p.location_name, '')) LIKE lower(?))"
        params.extend([like, like, like])

    query += " ORDER BY p.created_at DESC LIMIT ?"
    params.append(limit)

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    items = [
        {
            "id": r["id"],
            "user_id": r["user_id"],
            "user_email": r["user_email"] or "Anonymous / API",
            "user_name": r["user_name"] or "Anonymous",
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


@router.get("/routes")
def list_all_routes(
    q: str | None = Query(None),
    limit: int = Query(200, ge=1, le=1000),
) -> dict[str, Any]:
    """Return evacuation route searches across all users."""
    query = """
        SELECT r.*, u.email AS user_email, u.full_name AS user_name
        FROM route_history r
        LEFT JOIN users u ON u.id = r.user_id
        WHERE 1=1
    """
    params: list[Any] = []

    if q:
        like = f"%{q.strip()}%"
        query += (
            " AND (lower(coalesce(u.email, '')) LIKE lower(?)"
            " OR lower(coalesce(r.route_name, '')) LIKE lower(?)"
            " OR lower(coalesce(r.origin_label, '')) LIKE lower(?)"
            " OR lower(coalesce(r.destination_label, '')) LIKE lower(?))"
        )
        params.extend([like, like, like, like])

    query += " ORDER BY r.created_at DESC LIMIT ?"
    params.append(limit)

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    items = [
        {
            **dict(r),
            "user_email": r["user_email"] or "Anonymous / API",
            "user_name": r["user_name"] or "Anonymous",
        }
        for r in rows
    ]
    return {"status": "ok", "total": len(items), "items": items}


@router.get("/monitoring")
def hazard_monitoring() -> dict[str, Any]:
    """Aggregate real prediction distributions and geo-coordinates for Admin Hazard Monitoring."""
    with get_db_connection() as conn:
        by_hazard = conn.execute(
            "SELECT hazard_type, COUNT(*) AS count FROM prediction_history GROUP BY hazard_type"
        ).fetchall()
        by_risk = conn.execute(
            "SELECT risk_level, COUNT(*) AS count FROM prediction_history GROUP BY risk_level"
        ).fetchall()
        recent_points = conn.execute(
            """
            SELECT id, hazard_type, latitude, longitude, location_name, probability, risk_level, created_at
            FROM prediction_history
            ORDER BY created_at DESC
            LIMIT 250
            """
        ).fetchall()

    return {
        "status": "ok",
        "hazard_distribution": [{"name": r["hazard_type"], "value": r["count"]} for r in by_hazard],
        "risk_distribution": [{"name": r["risk_level"], "value": r["count"]} for r in by_risk],
        "points": [dict(r) for r in recent_points],
    }


@router.get("/models")
def model_management() -> dict[str, Any]:
    """Return verified AI model metadata, loading status, and evaluation metrics."""
    import sys

    main_mod = sys.modules.get("backend.main") or sys.modules.get("main")
    if main_mod is None:
        import main as main_mod

    wf_loaded = main_mod.wildfire_predictor is not None and main_mod.wildfire_predictor.is_loaded
    ls_loaded = main_mod.landslide_predictor is not None and main_mod.landslide_predictor.is_loaded

    wf_metrics = _read_json_if_exists(PROJECT_ROOT / "models" / "india" / "wildfire" / "national_wildfire_metrics.json")
    ls_metrics = _read_json_if_exists(PROJECT_ROOT / "models" / "india" / "landslide" / "national_landslide_metrics.json")

    return {
        "status": "ok",
        "wildfire": {
            "loaded": wf_loaded,
            "model_type": main_mod.wildfire_predictor.model_type if wf_loaded else "Unavailable",
            "model_path": str(
                main_mod.NATIONAL_WILDFIRE_MODEL_PATH
                if main_mod.NATIONAL_WILDFIRE_MODEL_PATH.exists()
                else main_mod.WILDFIRE_MODEL_PATH
            ),
            "metadata": wf_metrics,
            "error": None if wf_loaded else "Wildfire model failed to load at startup.",
        },
        "landslide": {
            "loaded": ls_loaded,
            "model_type": main_mod.landslide_predictor.model_type if ls_loaded else "Unavailable",
            "model_path": str(
                main_mod.NATIONAL_LANDSLIDE_MODEL_PATH
                if main_mod.NATIONAL_LANDSLIDE_MODEL_PATH.exists()
                else main_mod.LANDSLIDE_MODEL_PATH
            ),
            "metadata": ls_metrics,
            "error": None if ls_loaded else "Landslide model failed to load at startup.",
        },
    }


@router.get("/analytics")
def system_analytics(days: int = Query(30, ge=1, le=3650)) -> dict[str, Any]:
    """Return real database-backed analytics with optional day lookback."""
    since_iso = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    with get_db_connection() as conn:
        pred_by_day = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS day,
                   SUM(CASE WHEN hazard_type = 'wildfire' THEN 1 ELSE 0 END) AS wildfire,
                   SUM(CASE WHEN hazard_type = 'landslide' THEN 1 ELSE 0 END) AS landslide
            FROM prediction_history
            WHERE created_at >= ?
            GROUP BY substr(created_at, 1, 10)
            ORDER BY day ASC
            """,
            (since_iso,),
        ).fetchall()

        routes_by_day = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS routes,
                   ROUND(AVG(COALESCE(distance_km, 0)), 2) AS avg_distance_km
            FROM route_history
            WHERE created_at >= ?
            GROUP BY substr(created_at, 1, 10)
            ORDER BY day ASC
            """,
            (since_iso,),
        ).fetchall()

        risk_breakdown = conn.execute(
            """
            SELECT risk_level, COUNT(*) AS count
            FROM prediction_history
            WHERE created_at >= ?
            GROUP BY risk_level
            """,
            (since_iso,),
        ).fetchall()

        top_users = conn.execute(
            """
            SELECT u.email, u.full_name, u.role, COUNT(p.id) AS prediction_count
            FROM users u
            LEFT JOIN prediction_history p ON p.user_id = u.id AND p.created_at >= ?
            GROUP BY u.id
            ORDER BY prediction_count DESC
            LIMIT 10
            """,
            (since_iso,),
        ).fetchall()

        totals = {
            "predictions": conn.execute(
                "SELECT COUNT(*) FROM prediction_history WHERE created_at >= ?", (since_iso,)
            ).fetchone()[0],
            "routes": conn.execute(
                "SELECT COUNT(*) FROM route_history WHERE created_at >= ?", (since_iso,)
            ).fetchone()[0],
            "new_users": conn.execute(
                "SELECT COUNT(*) FROM users WHERE created_at >= ?", (since_iso,)
            ).fetchone()[0],
        }

    return {
        "status": "ok",
        "days": days,
        "totals": totals,
        "predictions_by_day": [dict(r) for r in pred_by_day],
        "routes_by_day": [dict(r) for r in routes_by_day],
        "risk_breakdown": [{"name": r["risk_level"], "value": r["count"]} for r in risk_breakdown],
        "user_activity": [dict(r) for r in top_users],
    }


@router.get("/safe-zones")
def admin_list_safe_zones() -> dict[str, Any]:
    with get_db_connection() as conn:
        rows = conn.execute("SELECT * FROM safe_zones ORDER BY updated_at DESC").fetchall()
    return {"status": "ok", "total": len(rows), "items": [dict(r) for r in rows]}


@router.post("/safe-zones")
def admin_create_safe_zone(
    payload: SafeZoneCreate,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    now = utc_now_iso()
    with get_db_connection() as conn:
        cur = conn.execute(
            """
            INSERT INTO safe_zones (name, facility_type, state, latitude, longitude, contact_phone, capacity, notes, is_active, created_by, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                payload.name.strip(),
                payload.facility_type.strip(),
                payload.state.strip(),
                payload.latitude,
                payload.longitude,
                payload.contact_phone.strip() if payload.contact_phone else None,
                payload.capacity,
                payload.notes.strip() if payload.notes else None,
                1 if payload.is_active else 0,
                admin_user["id"],
                now,
                now,
            ),
        )
        zone_id = cur.lastrowid
        row = conn.execute("SELECT * FROM safe_zones WHERE id = ?", (zone_id,)).fetchone()

    log_audit_event(
        action="ADMIN_SAFE_ZONE_CREATED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="safe_zone",
        target_id=zone_id,
        details={"name": payload.name, "state": payload.state},
    )
    return {"status": "ok", "item": dict(row)}


@router.put("/safe-zones/{zone_id}")
def admin_update_safe_zone(
    zone_id: int,
    payload: SafeZoneUpdate,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    with get_db_connection() as conn:
        existing = conn.execute("SELECT * FROM safe_zones WHERE id = ?", (zone_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Safe zone record not found.")

        updates = payload.model_dump(exclude_unset=True)
        if not updates:
            return {"status": "ok", "item": dict(existing)}

        if "is_active" in updates and updates["is_active"] is not None:
            updates["is_active"] = 1 if updates["is_active"] else 0

        updates["updated_at"] = utc_now_iso()
        set_clause = ", ".join(f"{k} = ?" for k in updates.keys())
        conn.execute(
            f"UPDATE safe_zones SET {set_clause} WHERE id = ?",
            [*updates.values(), zone_id],
        )
        row = conn.execute("SELECT * FROM safe_zones WHERE id = ?", (zone_id,)).fetchone()

    log_audit_event(
        action="ADMIN_SAFE_ZONE_UPDATED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="safe_zone",
        target_id=zone_id,
        details={"updated_fields": list(updates.keys())},
    )
    return {"status": "ok", "item": dict(row)}


@router.delete("/safe-zones/{zone_id}")
def admin_delete_safe_zone(
    zone_id: int,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, str]:
    with get_db_connection() as conn:
        existing = conn.execute("SELECT name FROM safe_zones WHERE id = ?", (zone_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Safe zone record not found.")
        conn.execute("DELETE FROM safe_zones WHERE id = ?", (zone_id,))

    log_audit_event(
        action="ADMIN_SAFE_ZONE_DELETED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="safe_zone",
        target_id=zone_id,
        details={"name": existing["name"]},
    )
    return {"status": "ok", "message": "Safe zone deleted."}


@router.get("/settings")
def admin_get_settings() -> dict[str, Any]:
    """Return non-secret operational system settings."""
    with get_db_connection() as conn:
        rows = conn.execute("SELECT key, value, updated_at FROM system_settings").fetchall()
    settings_map = {r["key"]: r["value"] for r in rows}
    return {
        "status": "ok",
        "settings": {
            "default_max_risk_threshold": float(settings_map.get("default_max_risk_threshold", "0.70")),
            "default_route_gamma": float(settings_map.get("default_route_gamma", "2.0")),
            "allow_user_registration": settings_map.get("allow_user_registration", "true").lower() == "true",
            "maintenance_notice": settings_map.get("maintenance_notice", ""),
        },
    }


@router.put("/settings")
def admin_update_settings(
    payload: SystemSettingsUpdateRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
) -> dict[str, Any]:
    now = utc_now_iso()
    values = {
        "default_max_risk_threshold": str(payload.default_max_risk_threshold),
        "default_route_gamma": str(payload.default_route_gamma),
        "allow_user_registration": "true" if payload.allow_user_registration else "false",
        "maintenance_notice": payload.maintenance_notice.strip(),
    }
    with get_db_connection() as conn:
        for k, v in values.items():
            conn.execute(
                """
                INSERT INTO system_settings (key, value, updated_by, updated_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at
                """,
                (k, v, admin_user["id"], now),
            )

    log_audit_event(
        action="ADMIN_SYSTEM_SETTINGS_UPDATED",
        actor_user_id=admin_user["id"],
        actor_email=admin_user["email"],
        target_type="system_settings",
        details=values,
    )
    return admin_get_settings()


@router.get("/audit-logs")
def admin_audit_logs(
    action: str | None = Query(None),
    q: str | None = Query(None),
    limit: int = Query(200, ge=1, le=1000),
) -> dict[str, Any]:
    query = "SELECT * FROM audit_logs WHERE 1=1"
    params: list[Any] = []

    if action:
        query += " AND action = ?"
        params.append(action)
    if q:
        like = f"%{q.strip()}%"
        query += " AND (lower(coalesce(actor_email, '')) LIKE lower(?) OR lower(action) LIKE lower(?) OR lower(coalesce(details_json, '')) LIKE lower(?))"
        params.extend([like, like, like])

    query += " ORDER BY created_at DESC LIMIT ?"
    params.append(limit)

    with get_db_connection() as conn:
        rows = conn.execute(query, params).fetchall()

    items = [
        {
            "id": r["id"],
            "actor_user_id": r["actor_user_id"],
            "actor_email": r["actor_email"],
            "action": r["action"],
            "target_type": r["target_type"],
            "target_id": r["target_id"],
            "details": json.loads(r["details_json"]) if r["details_json"] else None,
            "created_at": r["created_at"],
        }
        for r in rows
    ]
    return {"status": "ok", "total": len(items), "items": items}
