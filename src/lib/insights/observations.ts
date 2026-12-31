// Plain-language observations from fixed rules with minimum sample sizes. They
// describe what was recorded and never suggest a cause.
import { WEEKDAYS } from "./format";
import { between, compareMonths, countBy, daysBetween, monthStart, weekday } from "./stats";
import type { Entry, Observations } from "./types";

/** Entries (and distinct days) an activity needs before it is described. */
export const MIN_ENTRIES = 5;
const MIN_WEEKDAY_ENTRIES = 10;
const MIN_LATE_ENTRIES = 10;
const MAX_ITEMS = 8;

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

function describe(name: string, entries: Entry[], today: string): string[] {
  const items: string[] = [];
  const days = [...new Set(entries.map((e) => e.day))];

  const month = monthStart(today);
  const from = [month, days[0]].sort()[1];
  const elapsed = daysBetween(from, today); // complete days only
  if (elapsed >= 10) {
    const perDay = new Map<string, number>();
    for (const { day } of between(entries, from, today)) perDay.set(day, (perDay.get(day) ?? 0) + 1);
    const repeated = [...perDay.values()].filter((n) => n >= 2).length;
    if (repeated * 2 >= elapsed) {
      items.push(`${name}: twice or more on ${Math.round((repeated / elapsed) * 100)}% of days this month (${repeated} of ${elapsed}).`);
    }
  }

  const months = compareMonths(entries, today);
  if (months.days >= 7 && months.change !== null && months.previousSameDays >= MIN_ENTRIES && Math.abs(months.change) >= 20) {
    items.push(
      `${name}: ${Math.abs(months.change)}% ${months.change > 0 ? "more" : "less"} often than in the same days last month (${months.current} and ${months.previousSameDays}).`,
    );
  }

  if (days.length >= MIN_ENTRIES) {
    const usual = Math.round(median(days.slice(1).map((day, i) => daysBetween(days[i], day))));
    const since = daysBetween(days.at(-1)!, today);
    if (since > usual * 2 && since >= 3) {
      items.push(`${name}: ${since} days since the last entry; the usual gap is about ${usual}.`);
    } else if (usual >= 2) {
      items.push(`${name}: typically every ${usual} days.`);
    }
  }

  if (entries.length >= MIN_WEEKDAY_ENTRIES && daysBetween(days[0], today) >= 21) {
    const counts = countBy(entries.map((e) => weekday(e.day)), 7);
    const top = Math.max(...counts);
    if (top / entries.length >= 0.3 && counts.filter((c) => c === top).length === 1) {
      items.push(`${name}: logged most on ${WEEKDAYS[counts.indexOf(top)]}s (${top} of ${entries.length}).`);
    }
  }
  return items;
}

export function observe(activities: { name: string; entries: Entry[] }[], today: string): Observations {
  const enough = activities.filter((a) => a.entries.length >= MIN_ENTRIES);
  const items = enough.flatMap((a) => describe(a.name, a.entries, today));

  // Late night is 22:00 to 03:59; the weekend is Saturday and Sunday by calendar day.
  const late = activities.flatMap((a) => a.entries).filter((e) => e.hour >= 22 || e.hour < 4);
  const weekend = late.filter((e) => weekday(e.day) >= 5).length;
  const firstLate = late.reduce((day, e) => (e.day < day ? e.day : day), today);
  if (late.length >= MIN_LATE_ENTRIES && weekend * 2 > late.length && daysBetween(firstLate, today) >= 14) {
    items.push(`Late-night entries fall mostly on weekends (${weekend} of ${late.length}).`);
  }

  const short = activities.length - enough.length;
  const missing = !activities.length
    ? "Observations appear once you have some activities."
    : short
      ? `${short} ${short === 1 ? "activity has" : "activities have"} fewer than ${MIN_ENTRIES} entries, too few to describe.`
      : items.length
        ? null
        : "Nothing stands out yet. Observations appear when a pattern is clear enough.";
  return { items: items.slice(0, MAX_ITEMS), missing };
}
