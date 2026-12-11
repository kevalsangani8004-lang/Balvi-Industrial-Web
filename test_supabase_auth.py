import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from supabase_auth import COMPANY_ID, SupabaseAuth, SupabaseError
from finished_products import FinishedProductStore
from outputs.balvi_desktop import BalviBridge


class FakeResponse:
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *_):
        return False

    def read(self):
        return self.payload


class SupabaseAuthTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.config = Path(self.temp.name) / "supabase-config.json"
        self.config.write_text(json.dumps({
            "project_url": "https://balvi-test.supabase.co",
            "publishable_key": "sb_publishable_test_only",
        }), encoding="utf-8")
        self.auth = SupabaseAuth(self.config)

    def tearDown(self):
        self.temp.cleanup()

    def test_sign_in_checks_active_company_and_uses_user_jwt(self):
        seen = []

        def urlopen(request, timeout=20):
            seen.append(request)
            if "/auth/v1/token?grant_type=password" in request.full_url:
                return FakeResponse({"access_token": "user.jwt.token", "refresh_token": "refresh", "expires_in": 3600,
                                     "user": {"id": "user-1", "email": "admin@balvi.example"}})
            if "company_memberships?" in request.full_url:
                self.assertIn(COMPANY_ID, request.full_url)
                return FakeResponse([{"company_id": COMPANY_ID, "user_id": "user-1", "role_id": "role-1",
                                      "display_name": "Admin", "status": "active"}])
            if "company_roles?" in request.full_url:
                return FakeResponse([{"role_key": "admin", "display_name": "Administrator"}])
            if "role_permissions?" in request.full_url:
                return FakeResponse([{"permission_key": "users.manage", "allowed": True}])
            self.fail("Unexpected HTTP route: " + request.full_url)

        with patch("supabase_auth.urllib.request.urlopen", side_effect=urlopen):
            result = self.auth.sign_in("admin@balvi.example", "correct-horse-battery")

        self.assertTrue(result["signedIn"])
        self.assertEqual(result["membership"]["role"]["role_key"], "admin")
        self.assertIn("users.manage", result["membership"]["permissions"])
        self.assertTrue(all(r.get_header("Authorization") == "Bearer user.jwt.token" for r in seen[1:]))
        self.assertTrue(all("service_role" not in r.full_url for r in seen))

    def test_missing_membership_denies_access_and_clears_session(self):
        def urlopen(request, timeout=20):
            if "/auth/v1/token?grant_type=password" in request.full_url:
                return FakeResponse({"access_token": "user.jwt.token", "refresh_token": "refresh", "expires_in": 3600,
                                     "user": {"id": "outside-user", "email": "outside@example.com"}})
            if "company_memberships?" in request.full_url:
                return FakeResponse([])
            if "/auth/v1/logout" in request.full_url:
                return FakeResponse({})
            self.fail("Unexpected HTTP route: " + request.full_url)

        with patch("supabase_auth.urllib.request.urlopen", side_effect=urlopen):
            with self.assertRaisesRegex(SupabaseError, "not active in BALVI"):
                self.auth.sign_in("outside@example.com", "correct-horse-battery")
        self.assertFalse(self.auth.status()["signedIn"])

    def test_missing_config_is_not_treated_as_authenticated(self):
        self.config.unlink()
        self.assertFalse(self.auth.status()["configured"])
        with self.assertRaisesRegex(SupabaseError, "Cloud setup is not configured"):
            self.auth.sign_in("admin@balvi.example", "password")

    def test_non_https_remote_project_is_rejected(self):
        self.config.write_text(json.dumps({"project_url": "http://example.com", "publishable_key": "public"}), encoding="utf-8")
        with self.assertRaisesRegex(SupabaseError, "must use HTTPS"):
            self.auth.sign_in("admin@balvi.example", "password")

    def test_desktop_bridge_keeps_finished_product_api_and_reports_local_mode(self):
        self.config.unlink()
        store = FinishedProductStore(Path(self.temp.name) / "products.sqlite3")
        try:
            bridge = BalviBridge(store, self.auth)
            setup = bridge.get_cloud_setup_info()
            self.assertTrue(setup["ok"])
            self.assertFalse(setup["data"]["configured"])
            self.assertTrue(bridge.get_products()["ok"])
        finally:
            store.close()


if __name__ == "__main__":
    unittest.main()
