# 02 · One-tap tracking and privacy

**Start here** — After 01, use the schema, auth guards and Home shell named in [plan.md](../plan.md). For extra interaction examples see sections 2–5 and 9 of [the original](../docs/original-plan.md). Work online first. Give 03 a single mutation interface to queue.

## Build

1. Add category and activity creation, editing, ordering, favorites, archive and restore. Support names, emoji, color, units, defaults and private flags. Offer optional starter suggestions from the original categories without seeding personal history. Keep archived history available.
2. Implement validated Route Handlers and shared types for events, counters, durations in seconds and ratings from 1 to 10. Use a valid configured default for one-tap numeric logs. Support overrides, timestamp, notes and optional private details. Accept stable client log IDs, make retries idempotent and distinguish two intentional taps. Return the saved record or a useful error.
3. Home shows today's count, last occurrence or Never, favorites and a floating add button for other activities. Offer compact list and two-column grid. Tap plus to log immediately, show subtle feedback, vibrate where supported and offer timed Undo. Reverse failed optimistic updates. Tap the name for recent history, long-press for options, drag to reorder and swipe to edit. Provide accessible button alternatives. Use Motion sparingly and respect reduced motion.
4. Add separate passkey reauthentication for private activities, hidden categories, Discreet Mode and optional inactivity lock. Enforce unlock expiry on the server. Clear sensitive UI and client state on lock or logout. Apply inherited privacy to reads, mutations, counts, recent items and errors. Add a setting to exclude private entries from general statistics even when unlocked. Keep private details protected on otherwise public logs.

## Prove it

Test all four types, invalid values, repeated IDs, independent taps, Undo, failure rollback, archiving and ordering after reload. Exercise three quick logs at phone width and record timing or an outstanding device check. Test locked direct requests, category privacy changes and automatic relock with synthetic records. Run affected tests and typecheck.

**Handoff** — Update [plan.md](../plan.md) with the mutation, visibility and lock helpers, test fixtures and activity detail route for 03 and 04.
