# 05 · Reminders, Shortcuts and NFC

**Start here** — After 04, use [plan.md](../plan.md) to locate goal evaluation, logging, owner auth and the PWA worker. See sections 8, 10 and 12 of [the original](../docs/original-plan.md) for scenarios.

## Build

1. Migrate reminders, push subscriptions, delivery state and revocable automation credentials. Add Settings controls to configure, test, pause and remove reminders. Support scheduled, recurring, elapsed-since-last-log, missing-by-time and weekly-target rules. Recompute due dates after edits, deletes, backfills and offline sync.
2. Run a separate Node process from this repository via `npm run worker`. Use PostgreSQL for scheduling and deduplication. Handle time zones, daylight-saving changes, restarts, overlapping runs, bounded retries and expired subscriptions. Avoid logging activity names, payloads or credentials.
3. Implement opt-in Web Push through the existing service worker. Request permission on a user tap, handle denial and offer unsubscribe. Use generic text such as “You have a routine reminder.” Keep names, IDs and notes off lock screens and notification URLs. Open the protected app on tap. Provide `npm run push:keys` for local VAPID key generation. Document `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in `.env.example`. Only the public key may reach the client.
4. Add a rate-limited HTTPS POST route for Shortcuts. Issue a revocable, write-only token scoped to one allowed activity. Store its hash, accept the token only as a bearer header, validate inputs and use the shared idempotent log service. Block locked private targets and reevaluate privacy after changes. Return minimal results.
5. Write a Shortcuts walkthrough with an example request, fresh per-tap request ID, safe retry, NFC automation and optional Action Button, Home Screen and Control Center launch paths. Keep tokens out of tags, URLs and shared shortcuts. Document network requirements.

## Prove it

Test all five rules with a fake clock and mock push transport, including early completion, duplicate workers and expired subscriptions. Test revoked, wrong-scope and replayed requests. Verify that retrying one request creates just one log. Run focused tests and typecheck. Record real iPhone checks separately using [WebKit's Home Screen guidance](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/).

**Handoff** — Update [plan.md](../plan.md) with worker startup, environment variable names, key generation, Shortcuts guide and remaining device checks. Keep actual keys out.
