"""Native desktop shell for the original BALVI ERP interface."""
from __future__ import annotations

import ctypes
import os
import sys
import traceback
from pathlib import Path
from finished_products import FinishedProductAPI, FinishedProductStore
from supabase_auth import SupabaseAuth

COMPANY = 'BALVI INDUSTRIAL CORPORATION | Inventory ERP'
PORT = 18734
_MUTEX = None


class BalviBridge(FinishedProductAPI):
    """Keep the original finished-goods bridge and add the cloud-auth stage."""

    def __init__(self, store: FinishedProductStore, auth: SupabaseAuth):
        super().__init__(store)
        self.auth = auth

    @staticmethod
    def _cloud_result(fn, *args):
        try:
            return {"ok": True, "data": fn(*args)}
        except Exception as exc:
            return {"ok": False, "error": str(exc)}

    def get_cloud_setup_info(self): return self._cloud_result(self.auth.setup_info)
    def get_cloud_status(self): return self._cloud_result(self.auth.status)
    def cloud_sign_in(self, email, password): return self._cloud_result(self.auth.sign_in, email, password)
    def cloud_sign_out(self): return self._cloud_result(self.auth.sign_out)
    def cloud_admin_users(self, operation, data=None): return self._cloud_result(self.auth.admin_users, operation, data or {})


def resource_path(name: str) -> Path:
    root = Path(getattr(sys, '_MEIPASS', Path(__file__).resolve().parent))
    candidate = root / name
    if candidate.is_file(): return candidate
    output_copy = Path(__file__).resolve().parent / 'outputs' / name
    return output_copy if output_copy.is_file() else candidate


def acquire_single_instance() -> bool:
    global _MUTEX
    if os.name != 'nt':
        return True
    _MUTEX = ctypes.windll.kernel32.CreateMutexW(None, False, 'Local\\BalviIndustrialERP.WebView')
    return ctypes.windll.kernel32.GetLastError() != 183  # ERROR_ALREADY_EXISTS


def main() -> int:
    if not acquire_single_instance():
        ctypes.windll.user32.MessageBoxW(None, 'The BALVI Industrial ERP window is already running.', 'BALVI ERP is already open', 0x40)
        return 0
    finished_store = None
    try:
        import webview

        page = resource_path('Balvi_ERP.html')
        if not page.is_file():
            raise FileNotFoundError('The bundled BALVI interface file is missing.')
        local = Path(os.environ.get('LOCALAPPDATA', Path.home()))
        profile = local / 'BalviIndustrialERP' / 'webview-profile'
        profile.mkdir(parents=True, exist_ok=True)
        data_dir = local / 'BalviIndustrialERP'
        finished_store = FinishedProductStore(data_dir / 'finished_products.sqlite3')
        cloud = SupabaseAuth(data_dir / 'supabase-config.json')
        finished_api = BalviBridge(finished_store, cloud)

        webview.settings['ALLOW_DOWNLOADS'] = True
        webview.create_window(
            COMPANY,
            url=str(page),
            width=1440,
            height=940,
            min_size=(1050, 680),
            background_color='#f3f6fb',
            text_select=True,
            maximized=True,
            js_api=finished_api,
        )
        webview.start(
            http_server=True,
            http_port=PORT,
            private_mode=False,
            storage_path=str(profile),
        )
        return 0
    except Exception as exc:
        details = ''.join(traceback.format_exception(type(exc), exc, exc.__traceback__))
        log_dir = Path(os.environ.get('LOCALAPPDATA', Path.home())) / 'BalviIndustrialERP'
        log_dir.mkdir(parents=True, exist_ok=True)
        (log_dir / 'startup-error.log').write_text(details, encoding='utf-8')
        ctypes.windll.user32.MessageBoxW(None, f'{exc}\n\nA diagnostic log was saved to:\n{log_dir / "startup-error.log"}', 'BALVI ERP could not start', 0x10)
        return 1
    finally:
        if finished_store is not None:
            finished_store.close()


if __name__ == '__main__':
    raise SystemExit(main())
