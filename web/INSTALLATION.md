# Install and deploy BALVI ERP Web

This is the web edition in the separate `web/` folder. The Windows desktop ERP and its local database are not changed by installing or deploying this edition.

## Deploy the application to Vercel

1. Push this repository to GitHub and import it into Vercel.
2. In Vercel project settings, set **Root Directory** to `web` and enable installing dependencies from the lockfile.
3. Select Node.js 22.6 or later. Vercel should detect Next.js and pnpm from `package.json` and `pnpm-lock.yaml`.
4. Before deploying, configure these environment variables in Vercel for Preview and Production:

   - `NEXT_PUBLIC_SUPABASE_URL`: the Supabase project URL.
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: that project's publishable key.
   - `SUPABASE_SERVICE_ROLE_KEY`: optional, required for the Admin user-management panel. This is server-only and must never have a `NEXT_PUBLIC_` prefix.

5. Set the Supabase Auth Site URL to the production Vercel URL and add that URL to the Auth redirect allow list.
6. Apply the SQL migrations in `web/supabase/migrations/` in timestamp order using the Supabase CLI or SQL editor. Review them against the target project before production use.
7. Create the first owner account in Supabase Authentication → Users. Edit `web/supabase/bootstrap_first_admin.sql` to use that exact email, then run it once in the Supabase SQL editor.
8. Deploy, sign in, verify the company membership and role, and complete the release checks in `TESTING_AND_RELEASE.md` before entering live business data.

Vercel will provide the site URL. Users on other computers open that URL in a browser; they do not install a Windows executable.

## Run locally

Install Node.js 22.6 or later and pnpm 11. From this folder:

```powershell
pnpm install
Copy-Item .env.example .env.local
```

Set the Supabase URL and publishable key in `.env.local`, then run:

```powershell
pnpm dev
```

Visit `http://localhost:3000`. Do not commit `.env.local` or place the service-role key in a `NEXT_PUBLIC_` variable.

## User onboarding

The initial administrator can create company user accounts in **Admin → Users** after `SUPABASE_SERVICE_ROLE_KEY` is configured on the server. Assign a role and share the initial password through a private channel. Deactivate accounts in the same panel when access should end. Never create a second administrator through an untrusted public signup form.

## Updating the deployed web app

1. Keep the desktop program and web program as separate deliverables. Web application changes remain under `web/`.
2. Commit and push reviewed web changes to the connected GitHub branch. Vercel automatically builds a new deployment.
3. For database changes, add a new timestamped migration under `web/supabase/migrations/`; do not edit migrations already applied to production. Review and apply the migration using the release procedure, then verify the deployment.
4. Keep the previous successful Vercel deployment available for rollback. For schema rollback, use a forward corrective migration or the database restore procedure; do not assume reverting the web build reverses database writes.

More details are in `DATABASE_BACKUP_RESTORE.md` and `TESTING_AND_RELEASE.md`.
