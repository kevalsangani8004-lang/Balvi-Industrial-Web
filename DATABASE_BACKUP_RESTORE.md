# BALVI ERP Database Backup and Restore Strategy

Keep two independent copies: Supabase's project backup/restore facility where available, and a scheduled logical export stored outside the ERP computer. Also keep the existing local ERP backups until cloud migration is signed off. A database backup is not a substitute for the local rollback archives.

## Logical backup (Windows PowerShell)

Install the current Supabase CLI and PostgreSQL client tools. Link the existing project once with `supabase login` and `supabase link --project-ref YOUR_PROJECT_REF`. Store the database password only in the company's password manager. Create a dated, access-restricted backup folder outside the project directory, then run:

```powershell
$backupDir = Join-Path $env:USERPROFILE ("BALVI-DB-Backups\" + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
supabase db dump --linked -f (Join-Path $backupDir 'roles.sql') --role-only
supabase db dump --linked -f (Join-Path $backupDir 'schema.sql')
supabase db dump --linked -f (Join-Path $backupDir 'data.sql') --data-only --use-copy -x "storage.buckets_vectors" -x "storage.vector_indexes"
if ($LASTEXITCODE -ne 0) { throw 'Database backup failed; do not treat this backup as complete.' }
Get-FileHash (Join-Path $backupDir 'roles.sql'),(Join-Path $backupDir 'schema.sql'),(Join-Path $backupDir 'data.sql') -Algorithm SHA256 |
  Export-Csv (Join-Path $backupDir 'SHA256SUMS.csv') -NoTypeInformation
```

Repeat after important data changes and on a fixed schedule. Copy the completed folder to an encrypted, access-controlled location separate from both PCs. Test restores in a separate staging project; never test restore by overwriting production.

The logical dump excludes Supabase-managed `auth`, `storage`, and extension schemas. It does **not** preserve user passwords or make a complete Auth-project clone. For recovery of the same hosted project, prefer restoring a Supabase platform backup from **Database → Backups**. If rebuilding in a different project from logical SQL, recreate Auth users, map new Auth user IDs to the restored `company_memberships`, and reset passwords before opening access.

## Restore into a replacement or staging project

1. Create a blank Supabase project and take a fresh backup of the current target before restoring anything.
2. Configure the new project's Auth settings and apply this project's migrations first, or restore the matching schema backup into the empty project. Do not apply both copies of the same schema.
3. Create required Auth users before inserting memberships. If user IDs differ from the source project, map each user to the corresponding company membership before restoring application data. Have every user set a new password.
4. Use PostgreSQL `psql` with the database connection string from the new project's dashboard to restore the `roles.sql`, `schema.sql`, and `data.sql` files in the order required for the chosen target state. Use a transaction and stop on the first SQL error. Never run a restore against production until the staging restore and row counts have been checked.
5. Deploy the Edge Function, set the replacement project's URL and publishable key on each PC, then sign in as an administrator. Verify users, memberships, permissions, module row counts, stock totals, calibration dates, production totals, dispatch totals, and all reports before reopening entry.
6. Keep the former project read-only until the restored project has passed the verification checklist and the rollback window has ended.

Supabase point-in-time or dashboard restore can make the hosted project unavailable during recovery. Schedule it with all users signed out. Keep the local JSON/SQLite exports and `work/BALVI_Pre_Supabase_LocalData_20261030.zip` as a separate fallback for the migration period.

