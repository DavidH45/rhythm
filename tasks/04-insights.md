# 04 · Optional goals and useful insights

**Start here** — After 03, find the shared date, history and privacy helpers in [plan.md](../plan.md). Sections 3, 7 and 12 of [the original](../docs/original-plan.md) have examples. Reuse the existing activity detail view.

## Build

1. Add the Goal migration, validation and Settings controls. Support daily, weekly and monthly targets and every-N-days intervals. Define the measurement and units for each tracking type. Keep goals optional. Never show pass/fail or completion badges for tracking-only activities.
2. Share a server aggregation layer between Insights and activity details. Return last occurrence, today/week/month/lifetime counts, average interval, longest gap, most common hour and weekday, plus meaningful amount totals, duration totals or average ratings. Define week boundaries and incomplete periods. Use the owner's time zone and exclude deleted records.
3. Add a heatmap, daily/weekly/monthly bars, time and weekday distributions, frequency trends, month comparisons and goal completion. Use Recharts where helpful, accessible text summaries and phone-sized layouts. Keep charts off Home.
4. Generate plain-language observations with deterministic rules and minimum sample sizes. Let the owner compare two activities over aligned dates. Explain missing observations and avoid causal claims. Show neutral empty and sparse states.
5. Apply visibility rules before aggregation. Hide private results on lock and honor the general-statistics exclusion setting. Invalidate summaries on edits, deletes, sync, time-zone or privacy changes. Avoid one database query per chart cell.

## Prove it

Use a fixed clock and a small fixture with known results. Verify zero and one record, repeated events, missing days, all four goal periods, daylight-saving boundaries, a zero comparison baseline and edits after sync. Check that private or deleted data cannot change visible counts, labels or observations when excluded. Run focused tests and typecheck. Inspect charts on a narrow screen.

**Handoff** — Update [plan.md](../plan.md) with goal evaluation, date boundaries, privacy filters and fixture paths for the reminder worker.
