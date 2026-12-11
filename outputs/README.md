# BALVI Industrial ERP

Windows desktop ERP for BALVI INDUSTRIAL CORPORATION. The application keeps the supplied HTML interface, includes Finished Product Management, and provides an in-app searchable User Manual covering every module. The dashboard now highlights calibration alerts, and a global search opens matching records directly.

## Included modules

- Materials Master, stock transactions, stock ledger, calibration, reports, and backup/restore. Calibration entries calculate the next due date from the instrument interval by default (editable). The calibration module prints instrument records, registers, and calibration history.
- Finished Product Master with generated IDs, categories, drawings, revisions, grades, specifications, units, ownership, and stock limits.
- Production posting with accepted/rejected calculation, optional manual raw-material consumption, atomic SQLite stock updates, and correction/reversal records.
- Finished-goods inward, dispatch with ownership checks, calculated stock, filtered history with running balances, date-based reports, print/PDF, and CSV exports.
- Full JSON backups include finished products, production and dispatch records, stock movements, and raw-material consumption links.

Finished product records are stored in a versioned SQLite database at `%LOCALAPPDATA%\BalviIndustrialERP\finished_products.sqlite3`. Existing material and calibration records stay in the app's persistent WebView profile; production consumption is synchronised into the existing material ledger with a retryable adjustment record.

## Run and build

The ready-to-run application and installer are in `outputs/`. To rebuild on Windows, run `build.ps1` in PowerShell. The build creates `outputs\BalviIndustrialERP.exe` and `outputs\Balvi_Industrial_ERP_Setup.exe` with the BALVI left-side logo icon.

## Verify

Run `python -m unittest -v test_erp test_finished_products`. The tests cover existing inventory behavior and the finished-product database workflows.
