"""Supabase password authentication and edge-function client for BALVI ERP.

Only the project URL and publishable/anon key belong on the desktop. User
access/refresh tokens remain in process memory and are discarded at exit.
Privileged account operations are delegated to the server-side Edge Function.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any


COMPANY_ID = "8f8e6a70-2a3e-4f01-8a4a-3b1623c0b001"


class SupabaseError(RuntimeError):
    pass


class SupabaseAuth:
    def __init__(self, config_path: str | Path):
        self.config_path = Path(config_path)
        self._access_token = ""
        self._refresh_token = ""
        self._expires_at = 0.0
        self._user: dict[str, Any] | None = None
        self._membership: dict[str, Any] | None = None

    def _config(self) -> dict[str, str]:
        try:
            data = json.loads(self.config_path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            raise SupabaseError(f"Cloud setup is not configured. Create {self.config_path} using the supplied config template.")
        except (OSError, json.JSONDecodeError) as exc:
            raise SupabaseError(f"Cloud setup file could not be read: {exc}") from exc
        url = str(data.get("project_url", "")).strip().rstrip("/")
        key = str(data.get("publishable_key", "")).strip()
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ("https", "http") or not parsed.netloc or not key:
            raise SupabaseError("Cloud setup is incomplete. Enter the Supabase project URL and publishable key.")
        if parsed.scheme != "https" and parsed.hostname not in ("localhost", "127.0.0.1"):
            raise SupabaseError("Supabase cloud connections must use HTTPS.")
        return {"url": url, "key": key}

    @staticmethod
    def _request(url: str, headers: dict[str, str], payload: dict[str, Any] | None = None,
                 timeout: int = 20) -> Any:
        body = None if payload is None else json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(url, data=body, headers=headers, method="GET" if body is None else "POST")
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                raw = response.read()
        except urllib.error.HTTPError as exc:
            detail = exc.read().decode("utf-8", errors="replace")
            try:
                parsed = json.loads(detail)
                detail = parsed.get("msg") or parsed.get("message") or parsed.get("error_description") or parsed.get("error") or detail
            except json.JSONDecodeError:
                pass
            raise SupabaseError(str(detail)[:700]) from exc
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            raise SupabaseError(f"Could not connect to Supabase: {exc}") from exc
        if not raw:
            return None
        try:
            return json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError as exc:
            raise SupabaseError("Supabase returned an invalid response.") from exc

    def _headers(self, bearer: str | None = None) -> dict[str, str]:
        cfg = self._config()
        return {"apikey": cfg["key"], "Authorization": "Bearer " + (bearer or cfg["key"]),
                "Content-Type": "application/json", "Accept": "application/json"}

    def sign_in(self, email: str, password: str) -> dict[str, Any]:
        cfg = self._config()
        result = self._request(cfg["url"] + "/auth/v1/token?grant_type=password", self._headers(),
                               {"email": email.strip(), "password": password})
        self._access_token = str(result.get("access_token", ""))
        self._refresh_token = str(result.get("refresh_token", ""))
        self._expires_at = time.time() + int(result.get("expires_in", 3600))
        self._user = result.get("user") or {}
        try:
            rows = self._request(
                cfg["url"] + "/rest/v1/company_memberships?select=company_id,user_id,role_id,display_name,status&company_id=eq." + COMPANY_ID +
                "&user_id=eq." + urllib.parse.quote(str(self._user.get("id", "")), safe="") + "&status=eq.active",
                self._headers(self._access_token))
            if not rows:
                raise SupabaseError("This account is not active in BALVI INDUSTRIAL CORPORATION. Contact your administrator.")
            self._membership = rows[0]
            role = self._request(
                cfg["url"] + "/rest/v1/company_roles?select=role_key,display_name&company_id=eq." + COMPANY_ID +
                "&id=eq." + urllib.parse.quote(str(self._membership["role_id"]), safe=""),
                self._headers(self._access_token))
            self._membership["role"] = (role or [{}])[0]
            role_permissions = self._request(
                cfg["url"] + "/rest/v1/role_permissions?select=permission_key,allowed&company_id=eq." + COMPANY_ID +
                "&role_id=eq." + urllib.parse.quote(str(self._membership["role_id"]), safe=""),
                self._headers(self._access_token))
            self._membership["permissions"] = [p["permission_key"] for p in role_permissions if p.get("allowed")]
        except Exception:
            self.sign_out()
            raise
        return self.status()

    def _ensure_token(self) -> None:
        if not self._refresh_token:
            raise SupabaseError("Sign in to BALVI ERP first.")
        if time.time() < self._expires_at - 60:
            return
        cfg = self._config()
        result = self._request(cfg["url"] + "/auth/v1/token?grant_type=refresh_token", self._headers(),
                               {"refresh_token": self._refresh_token})
        self._access_token = str(result.get("access_token", ""))
        self._refresh_token = str(result.get("refresh_token", self._refresh_token))
        self._expires_at = time.time() + int(result.get("expires_in", 3600))

    def _call_function(self, payload: dict[str, Any]) -> Any:
        self._ensure_token()
        cfg = self._config()
        return self._request(cfg["url"] + "/functions/v1/admin-users", self._headers(self._access_token), payload)

    def status(self) -> dict[str, Any]:
        try:
            configured = bool(self._config())
        except SupabaseError:
            configured = False
        return {"configured": configured, "signedIn": bool(self._access_token and self._user and self._membership),
                "user": ({"id": self._user.get("id"), "email": self._user.get("email")} if self._user else None),
                "membership": self._membership}

    def sign_out(self) -> dict[str, bool]:
        token = self._access_token
        self._access_token = self._refresh_token = ""
        self._expires_at = 0.0
        self._user = self._membership = None
        if token:
            try:
                cfg = self._config()
                self._request(cfg["url"] + "/auth/v1/logout", self._headers(token), {})
            except SupabaseError:
                pass
        return {"signedOut": True}

    def admin_users(self, operation: str, data: dict[str, Any] | None = None) -> dict[str, Any]:
        result = self._call_function({"operation": operation, "data": data or {}})
        return result if isinstance(result, dict) else {"data": result}

    def setup_info(self) -> dict[str, Any]:
        try:
            cfg = self._config()
            return {"configured": True, "present": True, "project_url": cfg["url"], "config_path": str(self.config_path)}
        except SupabaseError as exc:
            return {"configured": False, "present": self.config_path.exists(), "config_path": str(self.config_path), "message": str(exc)}

