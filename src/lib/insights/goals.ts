// Pure goal evaluation, shared with the reminder worker. A goal is measured in
// entries (event, rating), summed amount (counter) or summed seconds (duration).
// Past periods are judged against the current goal.
import { addDays } from "@/lib/time-zone";
import type { GoalDto, TrackingType } from "@/lib/tracking/schemas";
import { amountOf, between, daysBetween, monthStart, nextMonth, previousMonth, weekStart } from "./stats";
import type { Entry, GoalStatus } from "./types";

const PERIODS = {
  DAILY: { start: (day: string) => day, next: (key: string) => addDays(key, 1), previous: (key: string) => addDays(key, -1), keep: 30 },
  WEEKLY: { start: weekStart, next: (key: string) => addDays(key, 7), previous: (key: string) => addDays(key, -7), keep: 12 },
  MONTHLY: { start: monthStart, next: nextMonth, previous: previousMonth, keep: 12 },
};
const KEPT_GAPS = 12;

export function evaluateGoal(goal: GoalDto, type: TrackingType, entries: Entry[], today: string): GoalStatus {
  const { activityId, target, intervalDays } = goal;
  const base = { activityId, target, intervalDays };

  if (goal.period === "INTERVAL") {
    const days = [...new Set(entries.map((e) => e.day).filter((day) => day <= today))];
    const gaps = days.slice(1).map((day, i) => daysBetween(days[i], day)).slice(-KEPT_GAPS);
    const lastDay = days.at(-1) ?? null;
    const dueDay = lastDay && addDays(lastDay, intervalDays!);
    return {
      ...base,
      period: "INTERVAL",
      lastDay,
      dueDay,
      overdueDays: dueDay ? Math.max(0, daysBetween(dueDay, today)) : 0,
      history: { met: gaps.filter((gap) => gap <= intervalDays!).length, total: gaps.length },
    };
  }

  const { start, next, previous, keep } = PERIODS[goal.period];
  const measure = (from: string) => {
    const inside = between(entries, from, next(from));
    return type === "COUNTER" || type === "DURATION" ? amountOf(inside, type)! : inside.length;
  };
  const periodStart = start(today);
  const current = measure(periodStart);

  // Only complete periods since tracking began; a partial first period is left out.
  const first = entries[0]?.day;
  let met = 0;
  let total = 0;
  for (let key = previous(periodStart); first && key >= first && total < keep; key = previous(key)) {
    total++;
    if (measure(key) >= target) met++;
  }
  return {
    ...base,
    period: goal.period,
    current,
    reached: current >= target,
    periodStart,
    periodEnd: addDays(next(periodStart), -1),
    history: { met, total },
  };
}
