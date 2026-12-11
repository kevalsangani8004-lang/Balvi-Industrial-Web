# BALVI Supabase backup and restore plan

## Data protection setup

1. Keep schema migrations in `supabase/migrations/` and in the private GitHub repository. Database backups alone do not replace source control.
2. Download the administrator-only company JSON export from ERP → Backup & Restore after significant master-data changes. Store it encrypted and separately from the computers used for day-to-day ERP work.
3. Create periodic logical backups of the Supabase project and retain the database schema, data and role dumps together. Store them encrypted off-project. Keep the database URL/password in a secret manager; never save it in this repository or a shared chat.
4. Review Supabase Dashboard → Database → Backups. Supabase currently provides daily managed backups for paid plans; retention varies by plan. Point-in-Time Recovery is an optional add-on. Free-plan projects should make regular off-site CLI dumps.
5. Include the project ref, database major version, latest applied migration filename, backup timestamp, and retention owner in the backup log.

## Create a logical SQL backup (PowerShell)

Install the Supabase CLI, Docker Desktop, and PostgreSQL client tools first. From the `web/` folder, link the existing project. The database URL contains the database password; enter it only in a private PowerShell session and never commit it.

```powershell
supabase link --project-ref iufwguevuxnkwvphveyy
$env:BALVI_DB_URL = Read-Host "Enter the Supabase database connection string"
New-Item -ItemType Directory -Force .\private-backups | Out-Null
supabase db dump --remote="$env:BALVI_DB_URL" -f .\private-backups\roles.sql --role-only
supabase db dump --remote="$env:BALVI_DB_URL" -f .\private-backups\schema.sql
supabase db dump --remote="$env:BALVI_DB_URL" -f .\private-backups\data.sql --use-copy --data-only -x "storage.buckets_vectors" -x "storage.vector_indexes"
Remove-Item Env:\BALVI_DB_URL
```

Backups can contain employee names, email addresses, operational data, and security configuration. Encrypt the folder immediately and keep it outside the repository. Supabase CLI logical dumps exclude some managed schemas and Storage file contents; separately configure Auth, Realtime, Edge Functions, Storage objects, project settings, and any extension-managed data when rebuilding a project.

## Restore and validate

Prefer restoring a managed Supabase backup/PITR point through the Dashboard when available. It replaces the target database state and causes downtime; if there is uncertainty, restore into a new staging project first. For a manual SQL restore:

1. Pause ERP use and announce the maintenance window. Verify the selected backup timestamp and schema version with the BALVI owner.
2. Create or select an empty compatible Supabase project. Reconfigure required extensions and project settings.
3. Apply the saved role, schema, and data files with PostgreSQL `psql` using the target connection string. The official Supabase procedure uses one transaction, stops on SQL errors, and temporarily disables triggers for data import:

```powershell
$env:BALVI_RESTORE_DB_URL = Read-Host "Enter the target database connection string"
psql --single-transaction --set ON_ERROR_STOP=1 `
  --file .\private-backups\roles.sql `
  --file .\private-backups\schema.sql `
  --command "SET session_replication_role = replica" `
  --file .\private-backups\data.sql `
  --dbname "$env:BALVI_RESTORE_DB_URL"
Remove-Item Env:\BALVI_RESTORE_DB_URL
```

4. Verify restored company ID, memberships, role permissions, material counts, transaction balances, instrument/due-date pairs, finished stock ledgers, production and dispatch totals.
5. Reapply the first-admin procedure only if the restore does not include Auth users and company memberships. Reset Auth passwords as needed; database logical dumps exclude Supabase-managed Auth schema data.
6. Check Realtime publication and test a cross-browser refresh, then log in with the owner and one operator account. Resume production use only after those checks pass.
7. Preserve the pre-restore data snapshot until the owner reviews and approves the restored state.

Do not use the app's JSON download as a PostgreSQL restore file. It is an administrator-visible portable export for verification; it does not contain Auth secrets, database schema objects, or a safe import routine.

## Restore rehearsal

At least quarterly, restore a backup into a separate staging project. Confirm the web migrations apply, bootstrap/auth works, representative balances match, and permission boundaries still hold. Record the restoration duration and any missing project-level configuration.

For current Supabase backup, restore, and CLI flags, see the [official backup guide](https://supabase.com/docs/guides/platform/backups) and [official CLI backup/restore procedure](https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore).
