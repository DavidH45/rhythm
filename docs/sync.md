# History, offline and sync

## Code

- Server: history, calendar and device snapshot in `src/lib/server/history.ts`; create, edit, delete and restore in `server/tracking.ts`.
- Routes: `/api/history`, `/api/history/calendar`, `/api/offline`, `PATCH|DELETE /api/logs/[id]`, `POST /api/logs/[id]/restore`.
- Client: outbox and replay in `src/lib/client/sync.ts`, Dexie in `client/db.ts`, pure overlay rules in `lib/tracking/outbox.ts`.
- UI: `components/history/`, `components/sync/sync-status.tsx`, `components/offline/offline-view.tsx` (served as the service worker's `/~offline` fallback).
- Dates: `src/lib/time-zone.ts` (`dayKey`, `dayStart`, `addDays`, `toLocalInput`, `fromLocalInput`), always in the owner's zone.

## Conflict rules

- A mutation id is applied once (`AppliedMutation` table). A create's id is the log id.
- Changes to one log replay in order. A failure or conflict holds back only that log; no connection, 401 or 5xx stops the run.
- Deleting always wins and leaves a tombstone.
- An edit needs the current `version`; otherwise 409. The owner discards it or re-applies it. A deleted entry can only be discarded.
- Only restore clears a tombstone, and only for its own deletion with nothing changed since.
- A locked private activity answers 404; the queued entry is kept and retried.

## What the device holds

- Snapshot: non-private, non-archived activities and 30 days of their logs (500 at most), without notes or private details.
- Outbox: unsent changes, including notes typed for them, until the server accepts them. If the activity turns private meanwhile, the entry stays until synced or discarded.
- Sign-out clears both (with a warning if unsent). An expired session or the sign-in screen clears the snapshot and keeps the outbox.
- Private activities and private details are sent directly and need a connection.

## Offline limits

Log, edit and delete ordinary entries only. No notes on synced entries, search, calendar, filters, activity management or sign-out. Retroactive entries: set the time under an activity's options. Sync runs only while the app is open (no Background Sync on iOS).

## Tests

`tests/sync.test.ts` (outbox against real route handlers), `tests/history.test.ts` (days, DST, calendar, paging, search). On Windows run them from a path with an uppercase drive letter (`C:\`), or Vitest reports "failed to find the runner".
