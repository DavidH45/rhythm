# 01 · A working app behind owner sign-in

**Start here** — Read the handoff in [plan.md](../plan.md). No prerequisite. On an empty workspace, scaffold safely in a temporary directory if the generator rejects a nonempty folder. Keep the planning files. For details read only sections 12 and 13 of [the original](../docs/original-plan.md).

## Build

1. Use npm with a lockfile. Set up Next.js App Router, TypeScript, Tailwind, shadcn/ui, Lucide and a test runner. Document supported Node version, local PostgreSQL startup, migration, development, lint, typecheck, test and build commands in README. Ignore local secrets and build output. Supply a placeholder-only `.env.example`.
2. Create Prisma migrations for Category, Activity and ActivityLog using the original fields, plus owner settings and Better Auth session and passkey tables. Index common activity/time queries. Include soft deletion, source, change tracking for sync and a configurable IANA time zone. Leave goals and reminders to 04 and 05.
3. Use Better Auth and passkeys with one owner, no public registration and no default credentials. Provide `npm run owner:setup` as a private console command to issue a short-lived, single-use enrollment code. Require it for first passkey enrollment. Reject reuse or a second owner. Document lost-device recovery with server access. Support sign-out and session revocation. Use `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` and `PASSKEY_RP_ID`. See [passkey options](https://better-auth.com/docs/plugins/passkey).
4. Centralize server session checks and private access checks. Deny private access until 02 implements reauthentication. Expose `GET /api/health` with only readiness status and a DB check. Keep personal responses out of shared caches.
5. Build an installable Serwist shell, icons, manifest and offline fallback. Cache public assets only. Add Home, History, Insights and Settings bottom tabs, safe-area spacing, clear empty states and an accessible dark theme. Use `#0B0B0F` background, `#17171D` cards and `#8B5CF6` accent. Keep tap targets large.

## Prove it

Migrate an empty test database. Test first enrollment, rejected reuse, blocked registration, signed-out API access and sign-out. Run lint, typecheck, tests and production build. Check the manifest, worker and navigation at iPhone width. Document any real-device checks still needed.

**Handoff** — Update [plan.md](../plan.md) with the schema, guards, shell paths, working commands and test status. Never record credentials.
