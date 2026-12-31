// Pure aggregation over entries already filtered for visibility and sorted oldest
// first. Days are calendar days in the owner's zone; weeks start on Monday.
import { addDays, localDayHour } from "@/lib/time-zone";
import type { TrackingType } from "@/lib/tracking/schemas";
import type { Bucket, Charts, Comparison, CompareGroup, Entry, MonthComparison, Period, Stats } from "./types";

export const MIN_COMMON = 5;
export const MIN_COMPARE_DAYS = 14;
const MIN_GROUP_DAYS = 3;
const DAY_MS = 86_400_000;
const HEATMAP_WEEKS = 53;

export const round = (n: number) => Math.round(n * 1000) / 1000;
export const weekday = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS);
export const weekStart = (day: string) => addDays(day, -weekday(day));
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`;
export const nextMonth = (day: string) => monthStart(addDays(monthStart(day), 31));
export const previousMonth = (day: string) => monthStart(addDays(monthStart(day), -1));

export function toEntry(occurredAt: Date, amount: number | null, timeZone: string): Entry {
  return { at: occurredAt.getTime(), amount, ...localDayHour(occurredAt, timeZone) };
}

/** `type` null: several activities together, which have no common amount. */
export function amountOf(entries: Entry[], type: TrackingType | null): number | null {
  if (type === null || type === "EVENT") return null;
  const values = entries.flatMap((e) => (e.amount === null ? [] : [e.amount]));
  const sum = values.reduce((a, b) => a + b, 0);
  if (type !== "RATING") return round(sum);
  return values.length ? round(sum / values.length) : null;
}

const period = (entries: Entry[], type: TrackingType | null): Period => ({
  count: entries.length,
  amount: amountOf(entries, type),
});

/** Entries with from <= day < to. */
export const between = (entries: Entry[], from: string, to: string) => entries.filter((e) => e.day >= from && e.day < to);

export function countBy(values: number[], size: number): number[] {
  const counts = new Array<number>(size).fill(0);
  for (const value of values) counts[value]++;
  return counts;
}

/** The single most frequent index, or null on a tie or too few samples. */
function mode(counts: number[], samples: number): number | null {
  const top = Math.max(...counts);
  if (samples < MIN_COMMON || counts.filter((c) => c === top).length > 1) return null;
  return counts.indexOf(top);
}

export function summarize(entries: Entry[], type: TrackingType | null, today: string): Stats {
  const gaps = entries.slice(1).map((e, i) => (e.at - entries[i].at) / DAY_MS);
  const last = entries.at(-1);
  const tomorrow = addDays(today, 1);
  return {
    lastOccurredAt: last ? new Date(last.at).toISOString() : null,
    today: period(between(entries, today, tomorrow), type),
    week: period(between(entries, weekStart(today), tomorrow), type),
    month: period(between(entries, monthStart(today), tomorrow), type),
    lifetime: period(entries, type),
    averageIntervalDays: gaps.length ? (last!.at - entries[0].at) / DAY_MS / gaps.length : null,
    longestGapDays: gaps.length ? gaps.reduce((a, b) => Math.max(a, b), 0) : null,
    commonHour: mode(countBy(entries.map((e) => e.hour), 24), entries.length),
    commonWeekday: mode(countBy(entries.map((e) => weekday(e.day)), 7), entries.length),
  };
}

/** `count` buckets ending with the one that holds today. */
function buckets(
  entries: Entry[],
  type: TrackingType | null,
  today: string,
  count: number,
  start: (day: string) => string,
  previous: (key: string) => string,
): Bucket[] {
  const keys = [start(today)];
  while (keys.length < count) keys.unshift(previous(keys[0]));
  const grouped = new Map<string, Entry[]>(keys.map((key) => [key, []]));
  for (const entry of entries) grouped.get(start(entry.day))?.push(entry);
  return keys.map((key) => ({ key, partial: key === keys.at(-1), ...period(grouped.get(key)!, type) }));
}

export function compareMonths(entries: Entry[], today: string): MonthComparison {
  const month = monthStart(today);
  const previous = previousMonth(today);
  const days = daysBetween(month, today) + 1;
  const sameEnd = [addDays(previous, days), month].sort()[0];
  const current = between(entries, month, addDays(today, 1)).length;
  const previousSameDays = between(entries, previous, sameEnd).length;
  const reason = !entries.length || entries[0].day > previous
    ? "Tracking had not started at the beginning of last month."
    : previousSameDays === 0
      ? "Nothing was logged in the same days last month, so there is no percentage."
      : null;
  return {
    days,
    current,
    previousSameDays,
    previousFull: between(entries, previous, month).length,
    change: reason ? null : Math.round(((current - previousSameDays) / previousSameDays) * 100),
    reason,
  };
}

/** Entries per day for the last year, starting on a Monday. */
export function buildHeatmap(entries: Entry[], today: string): Charts["heatmap"] {
  const from = addDays(weekStart(today), -7 * (HEATMAP_WEEKS - 1));
  const days: Record<string, number> = {};
  for (const { day } of between(entries, from, addDays(today, 1))) days[day] = (days[day] ?? 0) + 1;
  return { from, to: today, days };
}

export function buildCharts(entries: Entry[], type: TrackingType | null, today: string): Charts {
  const firstDay = entries[0]?.day ?? null;
  // Four extra weeks feed the first trend points.
  const weeks = buckets(entries, type, today, 16, weekStart, (key) => addDays(key, -7));
  const weekly = weeks.slice(4).map((bucket, i) => {
    const window = weeks.slice(i + (bucket.partial ? 0 : 1), i + (bucket.partial ? 4 : 5));
    const known = !bucket.partial && firstDay !== null && window[0].key >= weekStart(firstDay);
    return { ...bucket, trend: known ? window.reduce((sum, w) => sum + w.count, 0) / 4 : null };
  });

  return {
    firstDay,
    heatmap: buildHeatmap(entries, today),
    daily: buckets(entries, type, today, 30, (day) => day, (key) => addDays(key, -1)),
    weekly,
    monthly: buckets(entries, type, today, 12, monthStart, previousMonth),
    hours: countBy(entries.map((e) => e.hour), 24),
    weekdays: countBy(entries.map((e) => weekday(e.day)), 7),
    months: compareMonths(entries, today),
  };
}

/** Two activities over the same complete days (today is left out). */
export function compareActivities(
  a: { id: string; entries: Entry[] },
  b: { id: string; entries: Entry[]; type: TrackingType },
  today: string,
): Comparison {
  const empty = { a: a.id, b: b.id, from: null, to: null, days: 0, daysA: 0, daysB: 0, both: 0, weekly: [], withA: null, withoutA: null };
  if (!a.entries.length || !b.entries.length) {
    return { ...empty, note: "Both activities need at least one entry." };
  }
  // At most the last twelve weeks, from when both were being tracked.
  const from = [a.entries[0].day, b.entries[0].day, addDays(today, -84)].sort()[2];
  if (from >= today) return { ...empty, note: "There is no complete day with both tracked yet." };

  const keys = Array.from({ length: daysBetween(from, today) }, (_, i) => addDays(from, i));
  const inA = between(a.entries, from, today);
  const inB = between(b.entries, from, today);
  const setA = new Set(inA.map((e) => e.day));
  const setB = new Set(inB.map((e) => e.day));

  const weekly = new Map<string, { key: string; a: number; b: number }>();
  for (const day of keys) weekly.set(weekStart(day), { key: weekStart(day), a: 0, b: 0 });
  for (const entry of inA) weekly.get(weekStart(entry.day))!.a++;
  for (const entry of inB) weekly.get(weekStart(entry.day))!.b++;

  const group = (days: string[]): CompareGroup => {
    const members = new Set(days);
    return {
      days: days.length,
      withB: days.filter((day) => setB.has(day)).length,
      ratingB: b.type === "RATING" ? amountOf(inB.filter((e) => members.has(e.day)), "RATING") : null,
    };
  };
  const withA = group(keys.filter((day) => setA.has(day)));
  const withoutA = group(keys.filter((day) => !setA.has(day)));
  const note =
    keys.length < MIN_COMPARE_DAYS
      ? `Comparing days needs ${MIN_COMPARE_DAYS} complete days with both tracked; ${keys.length} so far.`
      : Math.min(withA.days, withoutA.days) < MIN_GROUP_DAYS
        ? `Comparing days needs at least ${MIN_GROUP_DAYS} days with and ${MIN_GROUP_DAYS} without the first activity.`
        : null;

  return {
    a: a.id,
    b: b.id,
    from,
    to: addDays(today, -1),
    days: keys.length,
    daysA: setA.size,
    daysB: setB.size,
    both: withA.withB,
    weekly: [...weekly.values()],
    withA: note ? null : withA,
    withoutA: note ? null : withoutA,
    note,
  };
}
