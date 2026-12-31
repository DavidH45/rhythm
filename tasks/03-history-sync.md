# 03 · Editable history that survives a disconnect

**Start here** — After 02, locate its log mutations and visibility checks via [plan.md](../plan.md). Extend the existing data layer and Serwist worker. Use section 6 of [the original](../docs/original-plan.md) only for examples.

## Build

1. Implement a paginated timeline grouped by local day and a calendar with day drill-down. Support activity/category filters, search, editing timestamps and values, retroactive entries, notes, deletion and Undo. Link activity details to filtered history. Refresh Home after each change.
2. Use Dexie and IndexedDB for the minimum authorized offline data and a persistent outbox. A previously signed-in, unlocked user can reopen the app offline and log ordinary activities. Write each change and its pending status together. Show pending, failed, retry and synced states.
3. Replay on launch, reconnect, foreground and manual retry. Use stable mutation IDs, server deduplication, ordered changes, version checks and deletion tombstones. Define conflict handling so an old edit cannot resurrect a deletion. Test Undo before and after upload. Handle expired sessions by pausing sync until reauthentication.
4. Keep private records and notes out of persistent browser caches. Require online unlock for private actions and clearly explain that boundary in the UI. Respect locks offline. Isolate user data, handle visibility changes on refresh and clear local access on logout. Warn about unsynced work before discarding it. Never cache authenticated HTML or API responses in the service worker.

## Prove it

Using a production PWA build and synthetic data, log offline, reload offline, edit one entry, undo another and reconnect twice. Verify exact database counts and correct Home, timeline and calendar views. Simulate duplicate delivery, concurrent delete/edit, session expiry and a lock. Check search and dates across midnight and a daylight-saving change. Run focused sync and UI tests plus typecheck.

**Handoff** — Update [plan.md](../plan.md) with query paths, sync conflict rules, date utilities, offline limits and tests. Flag any iPhone-only checks for 06.
