# Supabase Implementation Status

## Current stage

**Stage 1 schema is deployed to BALVI ERP Staging (`iufwguevuxnkwvphveyy`, South Asia/Mumbai). Authentication setup and live role-boundary tests are still pending. No ERP module is synchronized.** The legacy application executable and its installer have not been rebuilt or replaced.

The migration was run in the Supabase dashboard SQL Editor on 2026-10-30 and returned “Success. No rows returned.” A follow-up query found 17 public tables, 17 RLS policies, the BALVI company row, four roles, 30 permissions, and 120 role-permission rows. This was a manual SQL Editor run, so it is not confirmed in Supabase CLI migration history. The migration now drops/recreates its policies safely so it can be replayed while migration history is reconciled. No Auth users or BALVI memberships existed at the time of verification. Public signups are now disabled, anonymous sign-ins are disabled, and email confirmation is enabled. The first administrator still needs to be created and bootstrapped.

Completed in the existing project:

- Company-level schema migration with roles, permission catalog, module tables, RLS, and read-only desktop table grants.
- Desktop authentication bridge. It accepts a project URL and publishable key, keeps user tokens in memory, and checks for an active BALVI membership.
- Hosted `admin-users` Edge Function for user creation, role changes, deactivation, and non-admin role permission changes.
- Admin & Users screen in the original interface.
- First administrator bootstrap SQL, connection config template, backup/restore strategy, and Windows install/update guide.
- Source and local-data rollback archives created before these changes.

The app deliberately displays an explicit local-data warning after cloud sign-in. Cloud business writes are not enabled yet. With this cloud-stage source, a packaged desktop app without a valid Supabase config stays locked; the old installed app/data have not been changed.

## Local checks completed

- `python -m unittest test_supabase_auth test_supabase_migration_contract test_erp test_finished_products` — 28 tests passed. Auth tests use mocked HTTP; the SQL checks are source-contract checks, not PostgreSQL execution.
- JavaScript parser check — all four inline script blocks parsed.
- `python -m py_compile supabase_auth.py outputs\balvi_desktop.py` — passed.
- The SQL schema migration was executed against staging. Actual client-token RLS isolation, anonymous access, disabled-user rejection, hosted login, and Edge Function behavior have **not** been verified yet. The TypeScript Edge Function has not been deployed. Cross-computer transactions and cloud concurrency have **not** been tested. No claim is made that authentication or synchronization is production-tested.

## Required to continue safely

The owner must create the first Auth user in the staging project using their own email and a privately entered password. The one-time `supabase/bootstrap_first_admin.sql` now assigns Administrator only when exactly one Auth user exists; run it after creating that user. Do not send a Supabase secret key or password in chat; credentials belong only in Supabase or the owner's password manager. Before using `supabase db push`, reconcile the manual SQL Editor run with CLI migration history; do not assume Supabase has tracked it.

After Stage 1 passes on staging, implement and test separate module migrations in order: (1) materials and raw stock; (2) calibration; (3) finished products, production and raw consumption; (4) dispatch and reports/realtime refresh. Each change needs transactional database RPCs, RLS/role tests, two-client race tests, and local-to-cloud count/balance reconciliation before the UI switches that module.

Rebuild the existing Windows executable only after the hosted schema/auth checks and all required module tests pass. Keep both rollback archives until the owner accepts the cloud records and application on every computer.

