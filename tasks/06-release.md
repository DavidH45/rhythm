# 06 · Arcane release, data recovery and final checks

**Start here** — After 05, read [plan.md](../plan.md), the [Arcane guide](../docs/arcane.md), package scripts and example environment. Use the existing app. The owner will deploy. Rehearse on disposable infrastructure only.

## Build

1. Add a production multi-stage `Dockerfile`, `.dockerignore`, root `compose.yaml` and complete `.env.example`. Exclude secrets, dumps, local caches and development artifacts. Run app processes as non-root. Build from the project directory without production secrets. Include runtime dependencies for the worker, owner setup and Prisma migrations.
2. Match the guide's service and variable names. Use `db` with pinned PostgreSQL major, persistent named volume and health check. Run `migrate` once with `prisma migrate deploy` after DB readiness. Gate `web` and `worker` on successful migration. Bind web inside the container to `0.0.0.0:3000` and publish only `127.0.0.1:3000:3000`. Add readiness checks and restart policies for long-running services. Keep database and worker ports internal. Construct `DATABASE_URL` from the documented DB settings. Validate runtime configuration without printing secrets.
3. Implement owner-authorized complete data export and deletion with fresh reauthentication, private unlock and explicit destructive confirmation. Include portable activity data, settings, goals and reminders. Exclude credentials from export. Revoke sessions, subscriptions and tokens on deletion. Clear offline state and prevent old queued writes restoring deleted data. Document independent backup retention.
4. Supply encrypted PostgreSQL backup and isolated restore procedures. Use the guide's commands or replace them with tested equivalents. Include scheduling, retention, off-host storage and separate key custody. Test restoration and row counts with synthetic data. Document recovery of the owner account and secrets.
5. Polish phone layouts, accessibility, motion, empty/error states and fast logging. Reconcile the guide with actual files and commands. Replace planning language about future files with verified instructions and link the Shortcuts walkthrough.

## Prove it

Run lint, typecheck, full tests and production build. Validate Compose and start a clean isolated stack. Check migration exit, readiness, owner enrollment, worker, sign-out, privacy, sync, analytics and reminder delivery with a mock. Restart and redeploy with data intact. Rehearse backup, restore, export and deletion on disposable data. Check for secret exposure in client output and image build context.

**Handoff** — Update [plan.md](../plan.md) with release status, checks actually run, device or host checks outstanding and the guide link. Never claim deployment or a real push based on a simulation.
