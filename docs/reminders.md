# Reminders and push

## Code

- Pure rules: `src/lib/reminders/rules.ts` (`dueOccurrence`, 6 h grace).
- Worker: `src/worker/main.ts` (`npm run worker`, every 30 s), one pass in `src/worker/run.ts`.
- Server: `lib/server/reminders.ts` (CRUD), `server/push.ts` (VAPID, transport, subscriptions), `server/automation.ts` (tokens), `server/rate-limit.ts`.
- Routes: `GET /api/reminders`, `PUT|DELETE /api/reminders/[id]`, `GET|POST|DELETE /api/push`, `POST /api/push/test`, `GET|POST /api/shortcuts/tokens`, `DELETE /api/shortcuts/tokens/[id]`, `POST /api/shortcuts/log` (bearer only; [guide](shortcuts.md)).
- UI: `app/(app)/settings/{reminder,notification,shortcut}-settings.tsx`, `lib/client/push.ts`, push handlers in `app/sw.ts`.
- Schema: `Reminder`, `PushSubscription`, `ReminderDelivery`, `AutomationToken` (migration `0005_reminders`).

## Rules

All times are wall-clock in the owner's zone. Nothing precomputed: every pass reads current logs.

- `SCHEDULED`: once, on a date. `RECURRING`: chosen weekdays. Both ignore logs.
- `MISSING`: chosen weekdays, if nothing is logged that day.
- `WEEKLY_TARGET`: chosen weekdays, if the Monday–Sunday measure (as for goals) is below target.
- `ELAPSED`: at the chosen time once N days have passed since the last logged day; once per due day; never if never logged.
- Saving, pausing or resuming clears delivery state; times before the save never fire.

## Delivery

- One `ReminderDelivery` per reminder, occurrence and device (unique). A conditional update claims it with a 2-minute lease, so concurrent or restarted workers are safe. A crash between send and save can resend; the push `topic` and notification `tag` collapse it.
- 5 attempts (backoff 1, 5, 15, 60 min), only while the occurrence is still due. 404/410 deletes the subscription.
- Text is fixed in the service worker; taps open `/`. No names or ids leave the server.

## Privacy

- Private activities may have reminders (the text is generic); listing and editing them needs an unlock.
- Tokens refuse private and archived targets on every request.
- `owner:setup -- --recover` deletes all subscriptions and tokens. Sign-out unsubscribes that device.

## Running

`web` and `worker` both need `DATABASE_URL` and `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`npm run push:keys`, once). The worker exits if any is missing, needs outbound HTTPS to the push services, `src/`, `tsconfig.json` (path aliases) and the generated Prisma client. One web instance assumed: the rate limit is in memory.
