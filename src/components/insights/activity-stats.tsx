import Link from "next/link";
import { Heatmap } from "@/components/insights/heatmap";
import { Card } from "@/components/ui/card";
import { describeGoal, formatHour, formatPeriod, formatSpan, WEEKDAYS } from "@/lib/insights/format";
import { MIN_COMMON } from "@/lib/insights/stats";
import type { ActivityInfo, ActivityStatsDto, GoalStatus, Stats } from "@/lib/insights/types";
import { formatLast } from "@/lib/tracking/format";

export function StatList({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 py-2">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function statRows(stats: Stats, activity: ActivityInfo, timeZone: string): [string, string][] {
  const count = stats.lifetime.count;
  const common = (value: string | null) =>
    value ?? (count < MIN_COMMON ? `Needs ${MIN_COMMON} entries` : "No single favourite");
  return [
    ["Last", formatLast(stats.lastOccurredAt, timeZone)],
    ["Today", formatPeriod(stats.today, activity)],
    ["This week", formatPeriod(stats.week, activity)],
    ["This month", formatPeriod(stats.month, activity)],
    ["All time", formatPeriod(stats.lifetime, activity)],
    ["Average interval", stats.averageIntervalDays === null ? "Needs 2 entries" : formatSpan(stats.averageIntervalDays)],
    ["Longest gap", stats.longestGapDays === null ? "Needs 2 entries" : formatSpan(stats.longestGapDays)],
    ["Most common time", common(stats.commonHour === null ? null : formatHour(stats.commonHour))],
    ["Most common day", common(stats.commonWeekday === null ? null : WEEKDAYS[stats.commonWeekday])],
  ];
}

export function GoalLine({ goal, activity, title }: { goal: GoalStatus; activity: ActivityInfo; title: string }) {
  const { now, past } = describeGoal(goal, activity);
  return (
    <div>
      <p className="font-medium">{title}</p>
      <p>{now}</p>
      <p className="text-sm text-muted-foreground">{past}</p>
    </div>
  );
}

/** Statistics on an activity's own page. Goals appear only if the owner set one. */
export function ActivityStats({ data }: { data: ActivityStatsDto }) {
  const { activity, stats, goal, timeZone, heatmap } = data;
  return (
    <>
      <Heatmap title="Activity" heatmap={heatmap} />
      <Card>
        <div className="flex items-center justify-between gap-3 pb-2">
          <h2 className="font-semibold">Statistics</h2>
          <Link href={`/insights?activity=${activity.id}`} className="inline-flex min-h-11 items-center text-sm text-ring underline">
            Charts
          </Link>
        </div>
        {goal && (
          <div className="border-b border-border pb-2">
            <GoalLine goal={goal} activity={activity} title="Goal" />
          </div>
        )}
        <StatList rows={statRows(stats, activity, timeZone)} />
      </Card>
    </>
  );
}
