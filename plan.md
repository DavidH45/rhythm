# Rhythm • Six tasks for six chats

Build a private, single-user iPhone PWA. Aim for one tap in under two seconds and three logs in under five. Goals are optional. Keep Home free of charts and mandatory checklists.

## Start each chat

Open the same project folder with the latest files. Paste this prompt every time, working in order, one chat at a time.

> Read plan.md and the brief linked by its first unchecked box. Implement only that task, verify it, then update the checkbox and handoff in plan.md. Resume any partial work first. Report the result and remaining manual checks briefly. I will deploy through Arcane myself.

- [x] 01 · [Build the PWA shell, database and owner sign-in](tasks/01-foundation.md)
- [x] 02 · [Log activities in one tap and protect private data](tasks/02-tracking.md)
- [x] 03 · [Edit history and sync offline changes](tasks/03-history-sync.md)
- [x] 04 · [Add optional goals, statistics and insights](tasks/04-insights.md)
- [x] 05 · [Send reminders and connect iPhone Shortcuts and NFC](tasks/05-reminders.md)
- [ ] 06 · [Package for Arcane, test recovery and verify the release](tasks/06-release.md)

**Deployment** — [Arcane setup guide](docs/arcane.md). The manager can be installed now. Deploy Rhythm after 06.

## Handoff for the next chat

Replace these four lines after each run. Keep them under 150 words total. Carry forward unresolved checks until verified.

- **Progress** — 01–05 done. 06 built (export/delete, Docker/Compose, backups, zero-setup `npm run dev`, optional `OWNER_PASSWORD` sign-in); stays unchecked: Docker blocked, virtualization disabled on this PC.
- **Entry points** — [Arcane guide](docs/arcane.md), [compose](compose.yaml), [Dockerfile](Dockerfile), [deploy/](deploy), [data.ts](src/lib/server/data.ts), [dev.ts](scripts/dev.ts), [local-db.ts](scripts/local-db.ts). Allowlist `.dockerignore`: add new root build files there. Only `migrate` builds the image.
- **Checks** — Passed: lint, typecheck, 93 tests, build, LAN-password phone walkthrough, Compose config; native rehearsal (PG18, worker, mock push, restart, encrypted backup/restore, export/delete, 390px).
- **Outstanding** — Image build, `compose up`, readiness, redeploy, image contents, deploy scripts with real Docker (WSL1 lacked DNS). Real iPhone (install, Face ID, gestures, safe areas, offline, reconnect, dates, charts, IndexedDB, timing, push, unsubscribe, export share sheet, Shortcut, NFC, Action Button, Control Center). `npm audit`.

## Agent rules to save usage

- Use the checklist as the progress record. Tick only your item after its implementation and available checks pass. Leave incomplete work unchecked. Distinguish environment limits from failures. If all six are checked, report completion.
- Read this page, your brief and relevant source files. [Original concept](docs/original-plan.md) preserves examples and field lists. Look up only a cited section when needed. Its old roadmap and future ideas are background.
- Search by symbol or path. Skip generated folders, dependency trees, lockfile contents, screenshots and long logs unless diagnosing a specific problem. Inspect the first relevant error and a few surrounding lines.
- Reuse installed tooling, shared components, validation and test fixtures. Run focused tests during edits and the brief's checks at the end. Save the full release rehearsal for 06.
- Keep secrets, real activity data and raw logs out of chat and handoffs. Preserve other work. Use synthetic fixtures and isolated databases for tests. Leave live deployment to the owner.

## Shared decisions

Use Next.js with TypeScript, Route Handlers, Prisma and PostgreSQL. Keep the reminder worker in this codebase. Use stable client UUIDs, one row per occurrence, UTC instants and the owner's IANA time zone for day boundaries. Enforce access on the server for every data path. A private category makes all its activities private. Locked data must never surface via totals, search, caches, exports or notifications. No ads or third-party analytics.
