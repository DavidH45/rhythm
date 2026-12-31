// Pure reminder rules. Nothing is precomputed: each call reads the current logs,
// so edits, deletes, backfills and synced offline entries take effect by themselves.
import { evaluateGoal } from "@/lib/insights/goals";
import type { Entry } from "@/lib/insights/types";
import { addDays, dayKey, fromLocalInput } from "@/lib/time-zone";
import type { ReminderDto, TrackingType } from "@/lib/tracking/schemas";

/** A reminder this late (worker down, retries) is dropped instead of sent. */
export const GRACE_MS = 6 * 60 * 60 * 1000;

export type Occurrence = { key: string; dueAt: Date };

/** 1 = Monday ... 7 = Sunday. */
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

/**
 * The occurrence to deliver now, if any. `key` names it for deduplication.
 * `entries` are the activity's logs, oldest first.
 */
export function dueOccurrence(
  rule: ReminderDto & { activeSince: Date },
  type: TrackingType,
  entries: Entry[],
  timeZone: string,
  now: Date,
): Occurrence | null {
  if (!rule.enabled) return null;
  const today = dayKey(now, timeZone);
  // Yesterday too: a late-evening time stays deliverable after midnight.
  for (const day of [today, addDays(today, -1)]) {
    // A time skipped by daylight saving moves forward; a repeated one counts once.
    const dueAt = fromLocalInput(`${day}T${rule.time}`, timeZone);
    if (dueAt > now || dueAt < rule.activeSince || now.getTime() - dueAt.getTime() >= GRACE_MS) continue;
    const onWeekday = !!rule.weekdays?.includes(weekday(day));
    let key: string | null = null;
    switch (rule.kind) {
      case "SCHEDULED":
        if (day === rule.date) key = day;
        break;
      case "RECURRING":
        if (onWeekday) key = day;
        break;
      case "MISSING":
        // A catch-up log made since then also counts.
        if (onWeekday && !entries.some((e) => e.day >= day)) key = day;
        break;
      case "WEEKLY_TARGET": {
        if (!onWeekday) break;
        const goal = { activityId: rule.activityId, period: "WEEKLY" as const, target: rule.target!, intervalDays: null, enabled: true };
        const status = evaluateGoal(goal, type, entries, day);
        if (status.period !== "INTERVAL" && !status.reached) key = day;
        break;
      }
      case "ELAPSED": {
        const last = entries.at(-1)?.day;
        // Keyed by the due day, so each log earns at most one reminder.
        if (last && addDays(last, rule.intervalDays!) <= day) key = addDays(last, rule.intervalDays!);
        break;
      }
    }
    if (key) return { key, dueAt };
  }
  return null;
}
