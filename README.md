# BALVI Industrial ERP

Windows desktop ERP for BALVI INDUSTRIAL CORPORATION. The application keeps the supplied HTML interface and adds Finished Product Management as a first-class sidebar module.

## Supabase rollout status

The current source contains the first-stage Supabase company schema and authentication foundation. It is not yet a cloud-synchronized ERP release: business module writes are intentionally disabled in the cloud migration, and materials, stock, calibration, production, finished goods, and dispatch remain on the existing local data stores. Do not distribute the existing `outputs` executable as a cloud edition. Complete the hosted Supabase setup, module migrations, and integration/concurrency tests before rebuilding or replacing the installed executable.

See `SUPABASE_SETUP.md`, `DATABASE_BACKUP_RESTORE.md`, and `WINDOWS_INSTALL_AND_UPDATE.md` for the staged rollout and operational procedures.

## Included modules

- Materials Master, stock transactions, stock ledger, calibration, reports, and backup/restore.
- Finished Product Master with generated IDs, categories, drawings, revisions, grades, specifications, units, ownership, stock limits, and optional BOMs.
- Production posting with accepted/rejected calculation, optional BOM consumption, atomic SQLite stock updates, and correction/reversal records.
- Finished-goods inward, dispatch with ownership checks, calculated stock, filtered history with running balances, date-based reports, print/PDF, and CSV exports.
- Full JSON backups include finished products, BOMs, production and dispatch records, stock movements, and raw-material consumption links.

Finished product records are stored in a versioned SQLite database at `%LOCALAPPDATA%\BalviIndustrialERP\finished_products.sqlite3`. Existing material and calibration records stay in the app's persistent WebView profile; production consumption is synchronised into the existing material ledger with a retryable adjustment record.

## Run and build

The ready-to-run application and installer are in `outputs/`. To rebuild on Windows, run `build.ps1` in PowerShell. The build creates `outputs\BalviIndustrialERP.exe` and `outputs\Balvi_Industrial_ERP_Setup.exe` with the BALVI left-side logo icon.

## Verify

Run `python -m unittest -v test_erp test_finished_products`. The tests cover existing inventory behavior and the finished-product database workflows.
