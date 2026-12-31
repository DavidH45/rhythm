import { zonedDayStart } from "@/lib/time-zone";
import type { HomeActivity, HomeDto, TrackingType } from "./schemas";

export function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return [h && `${h} h`, m && `${m} min`, s && `${s} s`].filter(Boolean).join(" ") || "0 s";
}

export function formatAmount(type: TrackingType, unit: string | null, amount: number): string {
  if (type === "DURATION") return formatDuration(amount);
  if (type === "RATING") return `${amount}/10`;
  return [Math.round(amount * 1000) / 1000, unit].filter(Boolean).join(" ");
}

export function formatLast(iso: string | null, timeZone: string, now = new Date()): string {
  if (!iso) return "Never";
  const then = new Date(iso);
  const days = Math.round((zonedDayStart(now, timeZone).getTime() - zonedDayStart(then, timeZone).getTime()) / 86_400_000);
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000);
  if (days <= 0) {
    if (minutes < 1) return "Just now";
    return minutes < 60 ? `${minutes} min ago` : `${Math.floor(minutes / 60)} h ago`;
  }
  return days === 1 ? "Yesterday" : `${days} days ago`;
}

export type PendingLog = { id: string; activityId: string; occurredAt: string; amount: number | null };

/**
 * Server state plus taps the server has not reflected yet. Rolling a tap back
 * is just dropping it from `pending`.
 */
export function withPending(home: HomeDto, pending: PendingLog[]): HomeDto {
  if (!pending.length) return home;
  const dayStart = zonedDayStart(new Date(), home.timeZone).getTime();
  let todayCount = home.todayCount;
  const activities = home.activities.map((activity): HomeActivity => {
    let next = activity;
    for (const log of pending) {
      if (log.activityId !== activity.id) continue;
      const at = Date.parse(log.occurredAt);
      const today = at >= dayStart;
      if (today) todayCount++;
      const later = !next.lastOccurredAt || at > Date.parse(next.lastOccurredAt);
      next = {
        ...next,
        todayCount: next.todayCount + (today ? 1 : 0),
        todayTotal: today && log.amount !== null ? (next.todayTotal ?? 0) + log.amount : next.todayTotal,
        lastOccurredAt: later ? log.occurredAt : next.lastOccurredAt,
      };
    }
    return next;
  });
  return { ...home, todayCount, activities };
}
