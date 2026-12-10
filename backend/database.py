"""
SQLite Database & Safe Schema Migration Layer for HazardAI.

Stores:
- users (USER and ADMIN roles)
- prediction_history (linked to user_id when authenticated)
- route_history (linked to user_id when authenticated)
- safe_zones (admin-managed verified emergency safe zones & shelters)
- system_settings (non-secret operational settings)
- audit_logs (administrative and security audit trail)
"""

from __future__ import annotations

import json
import logging
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

logger = logging.getLogger(__name__)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "hazardai.db"


def get_db_path() -> Path:
    env_path = os.environ.get("HAZARDAI_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_db_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=15.0, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_database(db_path: Path | None = None) -> None:
    """Create tables and indexes safely if they do not already exist."""
    with get_db_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                full_name TEXT NOT NULL,
                email TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL CHECK(role IN ('USER', 'ADMIN')) DEFAULT 'USER',
                is_active INTEGER NOT NULL DEFAULT 1,
                phone TEXT,
                state TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_login_at TEXT
            );

            CREATE TABLE IF NOT EXISTS prediction_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                hazard_type TEXT NOT NULL CHECK(hazard_type IN ('wildfire', 'landslide')),
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                location_name TEXT,
                probability REAL NOT NULL,
                risk_level TEXT NOT NULL,
                input_params_json TEXT NOT NULL,
                within_validated_domain INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS route_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                start_latitude REAL NOT NULL,
                start_longitude REAL NOT NULL,
                end_latitude REAL NOT NULL,
                end_longitude REAL NOT NULL,
                origin_label TEXT,
                destination_label TEXT,
                route_name TEXT,
                distance_km REAL,
                duration_minutes REAL,
                overall_hazard_risk REAL,
                overall_risk_level TEXT,
                routing_provider TEXT,
                alternatives_count INTEGER NOT NULL DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'success',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS safe_zones (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                facility_type TEXT NOT NULL,
                state TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                contact_phone TEXT,
                capacity INTEGER,
                notes TEXT,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS system_settings (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                actor_email TEXT,
                action TEXT NOT NULL,
                target_type TEXT,
                target_id TEXT,
                details_json TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sos_requests (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sos_id TEXT NOT NULL UNIQUE,
                client_message_id TEXT UNIQUE,
                user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                emergency_type TEXT NOT NULL CHECK(emergency_type IN (
                    'Landslide', 'Wildfire', 'Flood', 'Medical Emergency',
                    'Accident', 'Trapped / Missing Person', 'Other'
                )),
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                location_description TEXT,
                affected_people INTEGER NOT NULL DEFAULT 1,
                message TEXT NOT NULL,
                contact_info TEXT,
                delivery_status TEXT NOT NULL DEFAULT 'Submitted to Server',
                response_status TEXT NOT NULL DEFAULT 'Pending' CHECK(response_status IN (
                    'Pending', 'Acknowledged', 'Responding', 'Resolved', 'Cancelled'
                )),
                assigned_responder TEXT,
                admin_notes TEXT,
                client_created_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS sos_status_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sos_request_id INTEGER NOT NULL REFERENCES sos_requests(id) ON DELETE CASCADE,
                previous_status TEXT,
                new_status TEXT NOT NULL,
                changed_by_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
                changed_by_email TEXT,
                note TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                recipient_user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
                recipient_role TEXT NOT NULL DEFAULT 'USER' CHECK(recipient_role IN ('USER', 'ADMIN')),
                title TEXT NOT NULL,
                message TEXT NOT NULL,
                notification_type TEXT NOT NULL,
                related_sos_id TEXT,
                is_read INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_pred_user_created ON prediction_history(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_route_user_created ON route_history(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_sos_user_created ON sos_requests(user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_sos_status_created ON sos_requests(response_status, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_sos_history_req ON sos_status_history(sos_request_id, created_at ASC);
            CREATE INDEX IF NOT EXISTS idx_notif_user_created ON notifications(recipient_user_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_notif_role_created ON notifications(recipient_role, created_at DESC);
            """
        )

        # Seed default operational system settings if absent
        now = utc_now_iso()
        default_settings = {
            "default_max_risk_threshold": "0.70",
            "default_route_gamma": "2.0",
            "allow_user_registration": "true",
            "maintenance_notice": "",
        }
        for k, v in default_settings.items():
            conn.execute(
                "INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)",
                (k, v, now),
            )

    logger.info("SQLite database initialized at %s", db_path or get_db_path())


def log_audit_event(
    action: str,
    actor_user_id: int | None = None,
    actor_email: str | None = None,
    target_type: str | None = None,
    target_id: str | int | None = None,
    details: dict[str, Any] | None = None,
    db_path: Path | None = None,
) -> None:
    """Record an administrative or security event in audit_logs."""
    try:
        with get_db_connection(db_path) as conn:
            conn.execute(
                """
                INSERT INTO audit_logs (actor_user_id, actor_email, action, target_type, target_id, details_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    actor_user_id,
                    actor_email,
                    action,
                    target_type,
                    str(target_id) if target_id is not None else None,
                    json.dumps(details) if details else None,
                    utc_now_iso(),
                ),
            )
    except Exception as exc:
        logger.warning("Failed to write audit log (%s): %s", action, exc)


def record_prediction_history(
    hazard_type: str,
    latitude: float,
    longitude: float,
    probability: float,
    risk_level: str,
    input_params: dict[str, Any],
    within_validated_domain: bool = True,
    user_id: int | None = None,
    location_name: str | None = None,
    db_path: Path | None = None,
) -> None:
    """Persist a wildfire or landslide prediction into prediction_history."""
    try:
        with get_db_connection(db_path) as conn:
            conn.execute(
                """
                INSERT INTO prediction_history (
                    user_id, hazard_type, latitude, longitude, location_name,
                    probability, risk_level, input_params_json, within_validated_domain, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    hazard_type,
                    float(latitude),
                    float(longitude),
                    location_name,
                    float(probability),
                    risk_level,
                    json.dumps(input_params),
                    1 if within_validated_domain else 0,
                    utc_now_iso(),
                ),
            )
    except Exception as exc:
        logger.warning("Failed to record prediction history: %s", exc)


def record_route_history(
    start_latitude: float,
    start_longitude: float,
    end_latitude: float,
    end_longitude: float,
    status: str,
    user_id: int | None = None,
    route_name: str | None = None,
    distance_km: float | None = None,
    duration_minutes: float | None = None,
    overall_hazard_risk: float | None = None,
    overall_risk_level: str | None = None,
    routing_provider: str | None = None,
    alternatives_count: int = 0,
    origin_label: str | None = None,
    destination_label: str | None = None,
    db_path: Path | None = None,
) -> None:
    """Persist an evacuation route search into route_history."""
    try:
        with get_db_connection(db_path) as conn:
            conn.execute(
                """
                INSERT INTO route_history (
                    user_id, start_latitude, start_longitude, end_latitude, end_longitude,
                    origin_label, destination_label, route_name, distance_km, duration_minutes,
                    overall_hazard_risk, overall_risk_level, routing_provider, alternatives_count,
                    status, created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user_id,
                    float(start_latitude),
                    float(start_longitude),
                    float(end_latitude),
                    float(end_longitude),
                    origin_label,
                    destination_label,
                    route_name,
                    distance_km,
                    duration_minutes,
                    overall_hazard_risk,
                    overall_risk_level,
                    routing_provider,
                    alternatives_count,
                    status,
                    utc_now_iso(),
                ),
            )
    except Exception as exc:
        logger.warning("Failed to record route history: %s", exc)
