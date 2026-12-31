import { formatAmount, formatDuration } from "@/lib/tracking/format";
import type { TrackingType } from "@/lib/tracking/schemas";
import type { ActivityInfo, GoalStatus, Period } from "./types";

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const times = (n: number) => `${n} ${n === 1 ? "time" : "times"}`;

/** Day keys carry no zone, so they are formatted as UTC. */
export const formatDay = (day: string, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", ...options });

export const formatHour = (hour: number) => `${String(hour).padStart(2, "0")}:00–${String((hour + 1) % 24).padStart(2, "0")}:00`;

export function formatSpan(days: number): string {
  if (days < 1) return `${Math.round(days * 24 * 10) / 10} h`;
  const rounded = Math.round(days * 10) / 10;
  return `${rounded} ${rounded === 1 ? "day" : "days"}`;
}

export function measureLabel(type: TrackingType): string | null {
  return type === "EVENT" ? null : type === "RATING" ? "Average rating" : type === "DURATION" ? "Time" : "Amount";
}

export function formatPeriod({ count, amount }: Period, activity: ActivityInfo): string {
  if (amount === null || !count) return times(count);
  const shown = activity.trackingType === "DURATION" ? Math.round(amount) : Math.round(amount * 10) / 10;
  const text = formatAmount(activity.trackingType, activity.unit, shown);
  return `${times(count)} · ${activity.trackingType === "RATING" ? "average " : ""}${text}`;
}

const GOAL_WORDS = { DAILY: ["today", "days"], WEEKLY: ["this week", "weeks"], MONTHLY: ["this month", "months"] } as const;

function goalAmount(value: number, activity: ActivityInfo): string {
  if (activity.trackingType === "DURATION") return formatDuration(value);
  if (activity.trackingType === "COUNTER") return formatAmount("COUNTER", activity.unit, value);
  return times(value);
}

export function describeGoal(goal: GoalStatus, activity: ActivityInfo): { now: string; past: string } {
  const { met, total } = goal.history;
  const percent = total ? `${Math.round((met / total) * 100)}% (${met} of ${total}` : "";
  if (goal.period === "INTERVAL") {
    const every = `Every ${goal.intervalDays} ${goal.intervalDays === 1 ? "day" : "days"}`;
    const due = !goal.dueDay
      ? "no entries yet"
      : goal.overdueDays
        ? `due ${goal.overdueDays} ${goal.overdueDays === 1 ? "day" : "days"} ago`
        : `next due by ${formatDay(goal.dueDay)}`;
    return { now: `${every} · ${due}`, past: total ? `Within the interval ${percent} recent gaps).` : "No past gaps to judge yet." };
  }
  const [now, unit] = GOAL_WORDS[goal.period];
  const counted = activity.trackingType === "EVENT" || activity.trackingType === "RATING";
  const progress = counted ? `${goal.current} of ${times(goal.target)}` : `${goalAmount(goal.current, activity)} of ${goalAmount(goal.target, activity)}`;
  return {
    now: `${progress} ${now}${goal.reached ? " · reached" : ""}`,
    past: total ? `Reached in ${percent} complete ${unit}).` : `No complete ${unit} to judge yet.`,
  };
}
