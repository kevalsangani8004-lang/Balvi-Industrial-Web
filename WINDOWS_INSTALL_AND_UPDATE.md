# BALVI ERP Windows Installation and Update Guide

This guide describes the intended rollout for the rebuilt cloud-enabled release. The executable must not be distributed as cloud-ready until the hosted schema, login, and required module tests have passed.

## Install on each Windows computer

1. Copy the approved BALVI ERP installer to the computer and run it. If Windows SmartScreen appears, verify the installer file was supplied by BALVI before choosing **More info → Run anyway**.
2. Start **BALVI Industrial ERP** from the desktop or Start menu.
3. For cloud sign-in, create `%LOCALAPPDATA%\BalviIndustrialERP\supabase-config.json` using `outputs/supabase-config.example.json`. Enter only the Supabase project URL and publishable key. Never put a Supabase secret key or database password in this file.
4. Sign in with a BALVI account created by the company administrator. Do not share one account among multiple staff members.
5. Until the staged migration is complete, the app displays a warning that ERP records remain local. Continue using the agreed existing local copy for live records; do not expect cross-computer synchronization at this stage.

Install the same release on each of the 2–5 computers. The configuration file is per Windows user and is not included in the installer.

## Update procedure

1. Before updating, have every user exit the ERP. Export a full ERP JSON backup from **Backup & Settings** on each machine that still contains local records. Copy each computer's `%LOCALAPPDATA%\BalviIndustrialERP` folder to the company's protected rollback location.
2. Review the release notes and confirm whether the update contains a SQL migration. Back up the hosted database before applying any cloud migration.
3. Run the approved new installer on each computer. It updates application binaries; it must not delete the local data directory or `supabase-config.json`.
4. Open the app and sign in. Check the version, one read-only sample in each migrated module, and that no older module has been reported as synchronized prematurely.
5. If the release fails, close the ERP and reinstall the previous approved version. Restore the prior local backup only if the new app changed local data. If a cloud migration was applied, use the tested database restore procedure; do not simply downgrade the app against a newer schema.

## Rollback records currently preserved

- `work/BALVI_Pre_Supabase_Rollback_20261030.zip` — pre-upgrade source/build rollback archive.
- `work/BALVI_Pre_Supabase_LocalData_20261030.zip` — pre-upgrade local data and WebView profile.

Keep both archives until all modules are migrated, reconciled, and accepted on every computer.

