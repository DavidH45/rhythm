# Goals, statistics and insights

## Code

- Pure rules (no server imports): `src/lib/insights/` (`stats.ts`, `goals.ts`, `observations.ts`, `format.ts`, `types.ts`).
- Server: `src/lib/server/insights.ts` (shared aggregation), `server/goals.ts`.
- Routes: `GET /api/insights?activity=&compare=`, `GET /api/activities/[id]/stats`, `GET /api/goals`, `PUT|DELETE /api/goals/[id]` (`id` = activity).
- UI: `components/insights/`, `app/(app)/settings/goal-settings.tsx`. `lib/client/changes.ts` reloads after sync and changes. Home has no charts or goals.
- Schema: `Goal` (migration `0004_goals`), validation `goalSave`/`goalError` in `lib/tracking/schemas.ts`.

## Goal evaluation

- At most one per activity; none means tracking only. Disabled goals are not evaluated. Changing tracking type deletes it.
- Measure: event and rating = entries; counter = summed amount; duration = summed seconds (entered as minutes).
- `DAILY`, `WEEKLY` (Monday–Sunday), `MONTHLY` (calendar): progress for the running period. History covers complete periods since the first log (30 days, 12 weeks or 12 months at most).
- `INTERVAL`: at least once every N days. `dueDay` = last logged day + N; overdue when today is later. History covers the last 12 gaps between logged days.
- Past periods are judged against the current goal.

## Statistics

- Days are calendar days in the owner's zone. Deleted logs and activities are excluded.
- Intervals and gaps are elapsed time. Common hour/day needs 5 entries and no tie.
- Month comparison: same number of days of last month; no percentage for a zero or missing baseline.
- Comparison: complete days (not today) since both began, 84 at most; needs 14 days and 3 with and without.
- Nothing is cached: each request reads current data.

## Privacy

- Activity statistics and goals use `includePrivate`; hidden ids answer 404.
- Insights (all of it, including the picker) uses `includePrivateInStats`.
- Filtering happens in the query, before aggregation.

## For the reminder worker (05)

- `evaluateGoal(goal, trackingType, entries, today)` in `insights/goals.ts`; build entries with `toEntry(occurredAt, amount, timeZone)`, sorted oldest first, and `today` with `dayKey(now, timeZone)`.
- "Due" means `reached === false` (periodic) or `dueDay <= today` (interval). Skip disabled goals and archived or deleted activities.
- A worker has no unlock: filter with `activityScope(false)` unless a notification is generic and names nothing private.

## Tests

`tests/insights.test.ts` (fixed clock in New York across a DST change).
