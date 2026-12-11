# BALVI ERP Supabase Setup (Stage 1: Schema and Login)

This file belongs to the existing BALVI ERP project. It adds the shared-company schema and user authentication foundation. **Business records still use the current local stores in this stage. The app displays a warning when cloud login is enabled; do not treat any ERP module as synchronized until its migration and multi-client tests are complete.**

## What is included

- `supabase/migrations/20261030150000_balvi_schema_auth.sql`: company schema, roles, permissions, RLS policies, and module tables.
- `supabase/bootstrap_first_admin.sql`: one-time assignment of the first Auth user to the BALVI administrator role.
- `supabase/functions/admin-users/index.ts`: server-side account creation, role assignment, deactivation, permission editing, and user listing.
- `supabase/config.toml`: JWT verification for the account-management function.
- Desktop login and Admin & Users panel in the original ERP interface.

The executable contains only a project URL and a publishable key when cloud login is configured. The Supabase secret key is read only in the hosted Edge Function environment. RLS is enabled on each ERP table and desktop clients have read-only table grants; all business writes remain disabled until validated atomic RPCs are introduced in later module migrations.

## Create and configure the Supabase project

1. Create a Supabase project in the BALVI account and keep its database password in a company password manager. For the initial staging and login tests, the Free plan avoids a subscription choice; do not put production records into the Free project until the owner has chosen a backup/availability plan. Current Free projects can pause after a week of low activity and have no automatic backups. Paid projects do not pause, and Pro currently includes daily backups; check Supabase's live [pricing](https://supabase.com/pricing) before choosing a paid plan. A hosted project is the data service required for computers in different locations; a desktop executable alone cannot provide shared cloud storage.
2. Create the project in an organization owned by BALVI. Give it a clear name such as `BALVI ERP Staging`. Choose the region closest to where staff will use it; **South Asia (Mumbai, `ap-south-1`)** is the nearest listed region for India. The primary region is also the core data location and is not a casual setting to change later.
3. In **Project Settings → API Keys**, copy the project URL and the **publishable** key (`sb_publishable_...`). Do not copy a secret key into the ERP folder or executable.
4. In **Authentication → Sign In / Providers → Email**, disable public sign-ups. Only the BALVI administrator should create users. Keep anonymous sign-in disabled.
5. Install the Supabase CLI, open PowerShell in the existing project folder, then run:

   ```powershell
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase db push
   supabase functions deploy admin-users
   ```

   Review the project reference carefully before `db push`; it applies the migration to the linked database. Do not run `db reset` against the hosted project.
6. Verify **Edge Functions → Secrets** includes Supabase's injected secret-key environment (`SUPABASE_SECRET_KEYS`). The desktop app must never receive that value. If the project's function runtime has not received the new secret-key environment, upgrade the project's Supabase key configuration before deployment; use the legacy service-role environment only as a temporary server-side compatibility fallback.
7. In **Authentication → Users**, create the BALVI administrator account. Edit `supabase/bootstrap_first_admin.sql`, replace the email placeholder with that exact email, and execute the file once in the Supabase SQL Editor. It intentionally refuses to run if a BALVI membership already exists.
8. Copy `outputs/supabase-config.example.json` to:

   ```text
   %LOCALAPPDATA%\BalviIndustrialERP\supabase-config.json
   ```

   Replace the example URL and publishable key. On Windows, `%LOCALAPPDATA%` normally resolves to `C:\Users\<your-name>\AppData\Local`. Do this separately on each computer. This file contains public connection settings only, never a secret key.
9. Open the BALVI ERP, sign in with the administrator account, and use **Admin & Users** to create staff accounts, assign a role, deactivate accounts, or change non-administrator role permissions.

## Stage 1 limits and rollout gate

Login, company membership, role checks, and account administration can be exercised after the hosted project is configured. Materials, stock transactions, calibration, finished products, production, consumption, and dispatch remain local until each later stage is implemented and tested. No cloud write path is enabled by this migration. The existing local data remains in place and can still be restored from the pre-upgrade data backup.

Before any module is switched, test a staging project first. Required checks include RLS for every role, cross-company denial, disabled-user denial, repeated idempotency keys, parallel stock issues, production with multiple material rows, parallel dispatch, and rollback after simulated failures. Move production records only after module-by-module reconciliation against the original local totals and reports.

## Account recovery

The Admin & Users panel deactivates an account by changing its BALVI membership to `disabled`; row-level policies then deny company records even while an old access token exists. Keep at least two active administrators. The UI prevents deactivating or demoting the last administrator and prevents administrators from changing their own role through this panel.

