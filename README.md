# Rhythm

A private, single-owner activity tracker (iPhone PWA). Plan and progress: [plan.md](plan.md). Deployment: [docs/arcane.md](docs/arcane.md).

## Requirements

- Node.js 24 LTS (or 22.12+). `.nvmrc` selects 24.
- npm 10 or newer (the lockfile is version 3). Check with `npm -v`.
- PostgreSQL 16 or newer.

## Set up and develop

```sh
npm ci
npm run dev
```

That is all. No Docker, database server or `.env` is needed. The command starts a private PostgreSQL from `node_modules` (data in `.dev/`), applies migrations, generates throwaway secrets and runs the app and reminder worker on [localhost:3000](http://localhost:3000).

Sign in with the local test password and PIN, set in `scripts/dev.ts`; set `OWNER_PASSWORD` and `OWNER_PIN` in `.env` to change them. To test on a phone on the same Wi-Fi, open the network address `dev` prints (Windows may ask you to allow Node through the firewall). Anyone on that network who knows the password can sign in, so use test data only.

The service worker is disabled in `dev`, so offline behaviour and push need a production build. Values in an optional `.env` override the defaults, for example your own `DATABASE_URL`.

After editing `prisma/schema.prisma`, run `npm run db:migrate:dev` with `DATABASE_URL` set (the local one is `postgresql://rhythm:rhythm-local@127.0.0.1:54329/rhythm`, while `npm run dev` runs). Keep the hand-written constraints and triggers at the end of `0001_init` in mind: Prisma does not know about them.

## Reminders

`npm run dev` runs the worker with its own keys. For production, `npm run push:keys` makes the `VAPID_*` pair. See [docs/reminders.md](docs/reminders.md) and [docs/shortcuts.md](docs/shortcuts.md).

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
```

Tests start their own local database. If you set `TEST_DATABASE_URL`, they **erase** that database instead; its name must end in `_test`.

## Owner access

There is one owner, with no sign-up. Production uses passkeys unless `OWNER_PASSWORD` is set (at least 12 characters); it has no default. `npm run owner:setup` prints a code that works once and expires after 10 minutes. Issuing another replaces it.

**Lost device:** with server access, run `npm run owner:setup -- --recover`. This removes every passkey and session, keeps all tracking data, and prints a new code.

Changing the app's hostname (`PASSKEY_RP_ID`) invalidates the passkey; recover the same way.
