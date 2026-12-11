# Testing and release gates

This document distinguishes local code checks from checks that require a configured Supabase project and a deployed web app. A successful local build does not mean cloud sync, login security, database permissions, or concurrent stock behavior have been verified against Supabase.

## Local checks

From `web/`, with Node.js 22.6+ and pnpm installed:

```powershell
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

These checks cover formatting/lint rules, TypeScript, unit-level workflow invariants, and production compilation. They do not exercise the hosted database.

## Required staging checks before live business data

Use a separate Supabase staging project and a test company or clearly marked test records. Do not use production stock for concurrency experiments.

1. Apply migrations in order and confirm every migration completes without error.
2. Create an owner, an administrator, a manager, an operator and a viewer. Confirm sign-in, sign-out, inactive-user rejection, and company membership isolation.
3. Attempt to read/write company records as an unauthenticated user and as a user without the required role permission. Confirm the database rejects the operation.
4. Verify Admin can create users, assign allowed roles, change non-admin role permissions, disable an account, and preserve at least one administrator. Confirm a disabled user loses access.
5. For materials, confirm opening quantity plus movements gives the expected balance, an insufficient outward movement is rejected, and reversals create an audit record.
6. For calibration, add and edit calibration records, then confirm the latest date plus interval becomes the instrument due date.
7. For finished goods, confirm ownership-separated balances, inward posting, and audited correction behavior.
8. For production, verify accepted quantity equals produced minus rejected; confirm raw-material consumption and finished output commit together. Force a shortage and confirm no partial write occurs.
9. For dispatch, verify the correct customer's stock is used, insufficient stock is rejected, and a valid reversal restores stock while preserving the audit trail.
10. Start two signed-in sessions. Submit competing outward, production-consumption, and dispatch operations that together exceed stock. Confirm no transaction makes a balance negative, only valid operations commit, and retries with the same idempotency key do not duplicate writes.
11. Verify Realtime refresh from another signed-in browser and CSV report contents.
12. Export the admin JSON snapshot and separately restore a database backup to staging. Confirm the restored schema, roles, balances and calibration due dates.

Record the project ref, migration versions, role used, expected result, observed result, and test date. Do not state a workflow is synchronized or secure until the corresponding staging check passes.

## Release and rollback

1. Back up the database and record the latest applied migration before release.
2. Deploy to Vercel Preview and run the staging checks against that deployment.
3. Apply reviewed production migrations in timestamp order. Keep the SQL file and applied timestamp in source control and release notes.
4. Promote the tested web build to Production and verify login, permissions, stock, calibration, production, dispatch, reports, and second-session updates.
5. If the app release fails, redeploy the previous successful Vercel deployment. If database changes caused the issue, apply a forward fix or restore from the tested backup; a web-only rollback does not undo database changes.
6. Keep the desktop ERP and its local data untouched until the web version passes the migration and business acceptance process.
