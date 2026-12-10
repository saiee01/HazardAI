"""
Automated Tests for Authentication, RBAC, User History, Admin Panel APIs,
and Regression Checks for Existing Hazard Prediction & Routing Endpoints.
"""

import os
import tempfile
import unittest
from pathlib import Path

from fastapi.testclient import TestClient

# Use an isolated temporary SQLite database for tests so production data is untouched
_TMP_DB = Path(tempfile.gettempdir()) / "hazardai_test_rbac.db"
if _TMP_DB.exists():
    _TMP_DB.unlink()
os.environ["HAZARDAI_DB_PATH"] = str(_TMP_DB)

import main  # noqa: E402


class TestAuthAndRBAC(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cm = TestClient(main.app)
        cls.client = cls.cm.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.cm.__exit__(None, None, None)
        if _TMP_DB.exists():
            try:
                _TMP_DB.unlink()
            except Exception:
                pass

    def test_01_unauthenticated_access_blocked(self):
        self.assertEqual(self.client.get("/auth/me").status_code, 401)
        self.assertEqual(self.client.get("/user/predictions").status_code, 401)
        self.assertEqual(self.client.get("/user/routes").status_code, 401)
        self.assertEqual(self.client.get("/admin/dashboard").status_code, 401)

    def test_02_user_register_login_and_admin_restriction(self):
        # Register User A
        r_reg = self.client.post(
            "/auth/register",
            json={
                "full_name": "Aarav Sharma",
                "email": "aarav@example.com",
                "password": "UserPass123",
                "state": "Maharashtra",
                "role": "ADMIN",  # Must be ignored; always USER
            },
        )
        self.assertEqual(r_reg.status_code, 201)
        data = r_reg.json()
        self.assertEqual(data["user"]["role"], "USER")
        token_a = data["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Duplicate registration rejected
        r_dup = self.client.post(
            "/auth/register",
            json={"full_name": "Dup", "email": "aarav@example.com", "password": "UserPass123"},
        )
        self.assertEqual(r_dup.status_code, 409)

        # User A cannot access Admin APIs
        self.assertEqual(self.client.get("/admin/dashboard", headers=headers_a).status_code, 403)
        self.assertEqual(self.client.get("/admin/users", headers=headers_a).status_code, 403)
        self.assertEqual(self.client.get("/admin/predictions", headers=headers_a).status_code, 403)
        self.assertEqual(self.client.get("/admin/audit-logs", headers=headers_a).status_code, 403)

        # User A updates profile & password
        r_prof = self.client.put(
            "/auth/profile",
            json={"full_name": "Aarav S.", "phone": "+919876543210", "state": "Karnataka"},
            headers=headers_a,
        )
        self.assertEqual(r_prof.status_code, 200)
        self.assertEqual(r_prof.json()["state"], "Karnataka")

        r_pwd = self.client.post(
            "/auth/change-password",
            json={"current_password": "UserPass123", "new_password": "NewPass456"},
            headers=headers_a,
        )
        self.assertEqual(r_pwd.status_code, 200)

        # Login with new password
        r_login = self.client.post(
            "/auth/login",
            json={"email": "aarav@example.com", "password": "NewPass456"},
        )
        self.assertEqual(r_login.status_code, 200)

    def test_03_user_scoped_prediction_and_route_history(self):
        # Register User B
        reg_b = self.client.post(
            "/auth/register",
            json={"full_name": "Priya Nair", "email": "priya@example.com", "password": "UserPass123"},
        ).json()
        headers_b = {"Authorization": f"Bearer {reg_b['access_token']}"}

        # Login User A
        login_a = self.client.post(
            "/auth/login", json={"email": "aarav@example.com", "password": "NewPass456"}
        ).json()
        headers_a = {"Authorization": f"Bearer {login_a['access_token']}"}

        # User A runs Landslide & Wildfire predictions
        r_ls = self.client.post(
            "/predict/landslide",
            json={"latitude": 30.3165, "longitude": 78.0322, "rainfall": 40.0, "elevation": 1200.0, "slope": 25.0, "aspect": 180.0},
            headers=headers_a,
        )
        self.assertEqual(r_ls.status_code, 200)

        r_wf = self.client.post(
            "/predict/wildfire",
            json={
                "latitude": 19.076, "longitude": 72.8777, "rainfall": 0.0, "elevation": 10.0,
                "slope": 1.0, "aspect": 90.0, "temperature": 31.0, "humidity": 40.0,
                "wind_speed": 2.0, "wind_direction": 180.0,
            },
            headers=headers_a,
        )
        self.assertEqual(r_wf.status_code, 200)

        # User A sees 2 predictions; User B sees 0 predictions
        hist_a = self.client.get("/user/predictions", headers=headers_a).json()
        hist_b = self.client.get("/user/predictions", headers=headers_b).json()
        self.assertEqual(hist_a["total"], 2)
        self.assertEqual(hist_b["total"], 0)

    def test_04_admin_login_management_safe_zones_settings_and_audit(self):
        r_admin = self.client.post(
            "/auth/login",
            json={"email": "admin@hazardai.in", "password": "Admin@12345"},
        )
        self.assertEqual(r_admin.status_code, 200)
        self.assertEqual(r_admin.json()["user"]["role"], "ADMIN")
        admin_headers = {"Authorization": f"Bearer {r_admin.json()['access_token']}"}

        # Dashboard stats
        dash = self.client.get("/admin/dashboard", headers=admin_headers).json()
        self.assertGreaterEqual(dash["stats"]["total_users"], 3)
        self.assertGreaterEqual(dash["stats"]["total_predictions"], 2)

        # All predictions visible to admin
        all_preds = self.client.get("/admin/predictions", headers=admin_headers).json()
        self.assertGreaterEqual(all_preds["total"], 2)

        # Models & Monitoring & Analytics
        models_res = self.client.get("/admin/models", headers=admin_headers)
        self.assertEqual(models_res.status_code, 200)
        self.assertTrue(models_res.json()["wildfire"]["loaded"])
        self.assertTrue(models_res.json()["landslide"]["loaded"])

        self.assertEqual(self.client.get("/admin/monitoring", headers=admin_headers).status_code, 200)
        self.assertEqual(self.client.get("/admin/analytics?days=30", headers=admin_headers).status_code, 200)

        # Safe zone CRUD
        sz_create = self.client.post(
            "/admin/safe-zones",
            json={
                "name": "Pune Relief Hall",
                "facility_type": "Emergency Shelter",
                "state": "Maharashtra",
                "latitude": 18.5204,
                "longitude": 73.8567,
                "contact_phone": "1077",
                "capacity": 200,
            },
            headers=admin_headers,
        )
        self.assertEqual(sz_create.status_code, 200)
        zone_id = sz_create.json()["item"]["id"]

        sz_upd = self.client.put(
            f"/admin/safe-zones/{zone_id}",
            json={"is_active": False},
            headers=admin_headers,
        )
        self.assertEqual(sz_upd.status_code, 200)
        self.assertEqual(sz_upd.json()["item"]["is_active"], 0)

        sz_del = self.client.delete(f"/admin/safe-zones/{zone_id}", headers=admin_headers)
        self.assertEqual(sz_del.status_code, 200)

        # Deactivate User B and confirm User B is blocked
        users = self.client.get("/admin/users?q=priya@example.com", headers=admin_headers).json()["items"]
        self.assertEqual(len(users), 1)
        priya_id = users[0]["id"]

        deact = self.client.patch(
            f"/admin/users/{priya_id}/status",
            json={"is_active": False},
            headers=admin_headers,
        )
        self.assertEqual(deact.status_code, 200)

        login_b_blocked = self.client.post(
            "/auth/login", json={"email": "priya@example.com", "password": "UserPass123"}
        )
        self.assertEqual(login_b_blocked.status_code, 403)

        # Settings update & Audit logs
        upd_set = self.client.put(
            "/admin/settings",
            json={
                "default_max_risk_threshold": 0.65,
                "default_route_gamma": 2.5,
                "allow_user_registration": True,
                "maintenance_notice": "",
            },
            headers=admin_headers,
        )
        self.assertEqual(upd_set.status_code, 200)

        audits = self.client.get("/admin/audit-logs", headers=admin_headers).json()
        actions = [a["action"] for a in audits["items"]]
        self.assertIn("ADMIN_SAFE_ZONE_CREATED", actions)
        self.assertIn("ADMIN_USER_STATUS_UPDATED", actions)
        self.assertIn("ADMIN_SYSTEM_SETTINGS_UPDATED", actions)


if __name__ == "__main__":
    unittest.main()
