"""
Automated Tests for SOS Emergency Assistance Module:
- User SOS creation, GPS coordinate validation, idempotent offline retry
- Admin SOS monitoring, statistics, status transitions, audit logging
- Cross-user isolation, RBAC enforcement, notifications, cancellation, rate limiting
"""

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

_TMP_DB = Path(tempfile.gettempdir()) / "hazardai_test_sos.db"
if _TMP_DB.exists():
    _TMP_DB.unlink()
os.environ["HAZARDAI_DB_PATH"] = str(_TMP_DB)

import main  # noqa: E402
import routers_sos  # noqa: E402


class TestSOSEmergencyModule(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cm = TestClient(main.app)
        cls.client = cls.cm.__enter__()

        # Clear rate limit state before tests
        with routers_sos._RATE_LIMIT_LOCK:
            routers_sos._SOS_SUBMISSIONS.clear()

        # Register User A
        r_a = cls.client.post(
            "/auth/register",
            json={
                "full_name": "SOS User A",
                "email": "sosa@example.com",
                "password": "Password123!",
                "state": "Uttarakhand",
            },
        )
        assert r_a.status_code == 201, r_a.text
        cls.user_a_token = r_a.json()["access_token"]

        # Register User B
        r_b = cls.client.post(
            "/auth/register",
            json={
                "full_name": "SOS User B",
                "email": "sosb@example.com",
                "password": "Password123!",
                "state": "Maharashtra",
            },
        )
        assert r_b.status_code == 201, r_b.text
        cls.user_b_token = r_b.json()["access_token"]

        # Login Seeded Admin
        r_adm = cls.client.post(
            "/auth/login",
            json={"email": "admin@hazardai.in", "password": "Admin@12345"},
        )
        assert r_adm.status_code == 200, r_adm.text
        cls.admin_token = r_adm.json()["access_token"]

    @classmethod
    def tearDownClass(cls):
        cls.cm.__exit__(None, None, None)
        if _TMP_DB.exists():
            try:
                _TMP_DB.unlink()
            except Exception:
                pass

    def _hdr(self, token: str) -> dict[str, str]:
        return {"Authorization": f"Bearer {token}"}

    def test_01_unauthenticated_blocked(self):
        self.assertEqual(self.client.post("/sos/create", json={}).status_code, 401)
        self.assertEqual(self.client.get("/sos/my-requests").status_code, 401)
        self.assertEqual(self.client.get("/admin/sos").status_code, 401)
        self.assertEqual(self.client.get("/admin/sos/statistics").status_code, 401)
        self.assertEqual(self.client.get("/notifications").status_code, 401)

    def test_02_validation_rejects_bad_coordinates(self):
        r = self.client.post(
            "/sos/create",
            headers=self._hdr(self.user_a_token),
            json={
                "emergency_type": "Landslide",
                "latitude": 120.0,
                "longitude": 78.0,
                "affected_people": 2,
                "message": "Road blocked",
            },
        )
        self.assertEqual(r.status_code, 422)

    def test_03_create_sos_and_idempotent_offline_retry(self):
        payload = {
            "client_message_id": "sos-msg-offline-uuid-001",
            "emergency_type": "Landslide",
            "latitude": 30.3165,
            "longitude": 78.0322,
            "location_description": "Dehradun Valley Road",
            "affected_people": 3,
            "message": "Landslide debris trapped our vehicle on mountain road.",
            "contact_info": "+91-9876543210",
            "client_created_at": "2026-12-10T10:00:00Z",
        }
        r1 = self.client.post("/sos/create", headers=self._hdr(self.user_a_token), json=payload)
        self.assertEqual(r1.status_code, 201, r1.text)
        data1 = r1.json()
        self.assertTrue(data1["sos_id"].startswith("SOS-"))
        self.assertEqual(data1["response_status"], "Pending")
        self.assertEqual(data1["delivery_status"], "Submitted to Server")
        self.assertFalse(data1["idempotent_replay"])
        self.__class__.primary_sos_id = data1["sos_id"]

        # Retry same offline client_message_id -> must not duplicate!
        r2 = self.client.post("/sos/create", headers=self._hdr(self.user_a_token), json=payload)
        self.assertEqual(r2.status_code, 201, r2.text)
        data2 = r2.json()
        self.assertEqual(data2["sos_id"], data1["sos_id"])
        self.assertTrue(data2["idempotent_replay"])

        # Confirm User A only has 1 SOS in /sos/my-requests
        r_my = self.client.get("/sos/my-requests", headers=self._hdr(self.user_a_token))
        self.assertEqual(r_my.status_code, 200)
        self.assertEqual(r_my.json()["total"], 1)

    def test_04_cross_user_isolation_and_rbac(self):
        sos_id = self.__class__.primary_sos_id
        # User B cannot view User A's SOS
        r_view = self.client.get(f"/sos/{sos_id}", headers=self._hdr(self.user_b_token))
        self.assertEqual(r_view.status_code, 403)

        # User B cannot cancel User A's SOS
        r_cancel = self.client.post(f"/sos/{sos_id}/cancel", headers=self._hdr(self.user_b_token))
        self.assertEqual(r_cancel.status_code, 403)

        # Normal user cannot access Admin SOS endpoints or modify status
        self.assertEqual(
            self.client.get("/admin/sos", headers=self._hdr(self.user_a_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.get("/admin/sos/statistics", headers=self._hdr(self.user_b_token)).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(
                f"/admin/sos/{sos_id}/status",
                headers=self._hdr(self.user_a_token),
                json={"status": "Acknowledged"},
            ).status_code,
            403,
        )

    def test_05_admin_lifecycle_and_notifications(self):
        sos_id = self.__class__.primary_sos_id

        # Admin sees SOS in list & statistics
        r_stats = self.client.get("/admin/sos/statistics", headers=self._hdr(self.admin_token))
        self.assertEqual(r_stats.status_code, 200)
        self.assertGreaterEqual(r_stats.json()["pending"], 1)

        r_list = self.client.get("/admin/sos", headers=self._hdr(self.admin_token))
        self.assertEqual(r_list.status_code, 200)
        self.assertTrue(any(item["sos_id"] == sos_id for item in r_list.json()["requests"]))

        # Admin received notification about new SOS
        r_adm_notif = self.client.get("/notifications", headers=self._hdr(self.admin_token))
        self.assertEqual(r_adm_notif.status_code, 200)
        self.assertGreaterEqual(r_adm_notif.json()["unread_count"], 1)

        # Admin acknowledges SOS
        r_ack = self.client.patch(
            f"/admin/sos/{sos_id}/status",
            headers=self._hdr(self.admin_token),
            json={
                "status": "Acknowledged",
                "assigned_responder": "SDRF Team Alpha",
                "admin_notes": "Alert verified; team mobilizing.",
            },
        )
        self.assertEqual(r_ack.status_code, 200, r_ack.text)
        self.assertEqual(r_ack.json()["response_status"], "Acknowledged")
        self.assertEqual(r_ack.json()["delivery_status"], "Acknowledged by Admin")

        # User A sees updated status & receives notification
        r_detail = self.client.get(f"/sos/{sos_id}", headers=self._hdr(self.user_a_token))
        self.assertEqual(r_detail.status_code, 200)
        self.assertEqual(r_detail.json()["response_status"], "Acknowledged")

        r_user_notif = self.client.get("/notifications", headers=self._hdr(self.user_a_token))
        self.assertEqual(r_user_notif.status_code, 200)
        self.assertGreaterEqual(r_user_notif.json()["unread_count"], 1)

        # Admin transitions to Responding -> Resolved
        r_resp = self.client.patch(
            f"/admin/sos/{sos_id}/status",
            headers=self._hdr(self.admin_token),
            json={"status": "Responding", "admin_notes": "Rescue unit en route."},
        )
        self.assertEqual(r_resp.status_code, 200)
        self.assertEqual(r_resp.json()["response_status"], "Responding")

        r_res = self.client.patch(
            f"/admin/sos/{sos_id}/status",
            headers=self._hdr(self.admin_token),
            json={"status": "Resolved", "admin_notes": "All 3 individuals safely evacuated."},
        )
        self.assertEqual(r_res.status_code, 200)
        self.assertEqual(r_res.json()["response_status"], "Resolved")
        self.assertGreaterEqual(len(r_res.json()["status_history"]), 4)

        # Cannot cancel an already Resolved SOS
        r_bad_cancel = self.client.post(f"/sos/{sos_id}/cancel", headers=self._hdr(self.user_a_token))
        self.assertEqual(r_bad_cancel.status_code, 400)

        # Verify audit logs contain ADMIN_UPDATE_SOS_STATUS
        r_audit = self.client.get("/admin/audit-logs", headers=self._hdr(self.admin_token))
        self.assertEqual(r_audit.status_code, 200)
        actions = [l["action"] for l in r_audit.json()["items"]]
        self.assertIn("ADMIN_UPDATE_SOS_STATUS", actions)

    def test_06_user_cancel_and_rate_limit(self):
        # User B creates and cancels their own SOS
        r_c = self.client.post(
            "/sos/create",
            headers=self._hdr(self.user_b_token),
            json={
                "emergency_type": "Flood",
                "latitude": 19.076,
                "longitude": 72.8777,
                "affected_people": 1,
                "message": "False alarm test flood alert.",
            },
        )
        self.assertEqual(r_c.status_code, 201)
        sos_b = r_c.json()["sos_id"]

        r_cancel = self.client.post(f"/sos/{sos_b}/cancel", headers=self._hdr(self.user_b_token))
        self.assertEqual(r_cancel.status_code, 200)
        self.assertEqual(r_cancel.json()["response_status"], "Cancelled")

        # Test rate limiting on User B (remaining 4 allowed in 60s window, 6th returns 429)
        for i in range(4):
            res = self.client.post(
                "/sos/create",
                headers=self._hdr(self.user_b_token),
                json={
                    "emergency_type": "Other",
                    "latitude": 19.076,
                    "longitude": 72.8777,
                    "affected_people": 1,
                    "message": f"Rate limit check {i}",
                },
            )
            self.assertEqual(res.status_code, 201)

        r_429 = self.client.post(
            "/sos/create",
            headers=self._hdr(self.user_b_token),
            json={
                "emergency_type": "Other",
                "latitude": 19.076,
                "longitude": 72.8777,
                "affected_people": 1,
                "message": "Should exceed rate limit",
            },
        )
        self.assertEqual(r_429.status_code, 429)


if __name__ == "__main__":
    unittest.main()
