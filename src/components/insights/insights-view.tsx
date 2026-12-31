"use client";

import { InsightsSkeleton } from "@/components/skeletons";
import { Heatmap } from "@/components/insights/heatmap";
import { Segmented } from "@/components/ui/segmented";
import { ChartColumn } from "lucide-react";
import { useState } from "react";
import { EmptyState, Page } from "@/components/page";
import { Field, Select } from "@/components/tracking/fields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useResource } from "@/lib/client/api";
import { useDataChanges } from "@/lib/client/changes";
import { useOutbox } from "@/lib/client/sync";
import { formatDay, formatHour, measureLabel, times, WEEKDAYS } from "@/lib/insights/format";
import type { ActivityInfo, Bucket, Comparison, InsightsDto } from "@/lib/insights/types";
import { GoalLine, StatList, statRows } from "./activity-stats";
import { Bars } from "./charts";

const PRIMARY = "var(--primary)";
const SECOND = "#f59e0b";

export function InsightsView({ initial }: { initial: string }) {
  const [activity, setActivity] = useState(initial);
  const [compare, setCompare] = useState("");
  const params = new URLSearchParams();
  if (activity) params.set("activity", activity);
  if (activity && compare) params.set("compare", compare);
  const { data, error, reload } = useResource<InsightsDto>(`/api/insights?${params}`);
  useDataChanges(() => void reload());
  const unsent = useOutbox().length;

  if (!data) {
    if (!error) return <InsightsSkeleton />;
    return (
      <Page title="Insights">
        <Card className="flex flex-col gap-3">
          <p role="alert">{error}</p>
          <Button onClick={() => void reload()}>Try again</Button>
        </Card>
      </Page>
    );
  }
  const selected = data.activities.find((a) => a.id === data.selected);
  const named = (a: ActivityInfo) => `${a.icon} ${a.name}${a.isArchived ? " (archived)" : ""}`;

  return (
    <Page title="Insights">
      {error && (
        <p role="status" className="text-muted-foreground">
          {error}
        </p>
      )}
      {unsent > 0 && <p className="text-sm text-muted-foreground">Unsent changes are not included yet.</p>}
      {data.privateExcluded && (
        <p className="text-sm text-muted-foreground">Private entries are left out of general statistics.</p>
      )}
      <Field label="Show">
        <Select
          value={data.selected ?? ""}
          onChange={(e) => {
            setActivity(e.target.value);
            setCompare("");
          }}
        >
          <option value="">All activities</option>
          {data.activities.map((a) => (
            <option key={a.id} value={a.id}>
              {named(a)}
            </option>
          ))}
        </Select>
      </Field>

      {data.stats.lifetime.count === 0 ? (
        <EmptyState icon={ChartColumn} title="No entries yet" hint="Patterns appear once you have some logs." />
      ) : (
        <>
          <Card className="flex flex-col gap-2">
            <h2 className="font-semibold">Observations</h2>
            <ul className="flex flex-col gap-2">
              {data.observations.items.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
            {data.observations.missing && <p className="text-sm text-muted-foreground">{data.observations.missing}</p>}
          </Card>

          {data.goals.length > 0 && (
            <Card className="flex flex-col gap-3">
              <h2 className="font-semibold">Goals</h2>
              {data.goals.map((goal) => {
                const owner = data.activities.find((a) => a.id === goal.activityId)!;
                return <GoalLine key={goal.activityId} goal={goal} activity={owner} title={named(owner)} />;
              })}
            </Card>
          )}

          <Card>
            <h2 className="font-semibold">Summary</h2>
            {selected ? (
              <StatList rows={statRows(data.stats, selected, data.timeZone)} />
            ) : (
              <StatList
                rows={[
                  ["Today", times(data.stats.today.count)],
                  ["This week", times(data.stats.week.count)],
                  ["This month", times(data.stats.month.count)],
                  ["All time", times(data.stats.lifetime.count)],
                ]}
              />
            )}
          </Card>
          <Details data={data} activity={selected} />
        </>
      )}

      {selected && data.activities.length > 1 && (
        <Card className="flex flex-col gap-3">
          <h2 className="font-semibold">Compare</h2>
          <Field label={`Compare ${selected.name} with`}>
            <Select value={compare} onChange={(e) => setCompare(e.target.value)}>
              <option value="">Nothing</option>
              {data.activities
                .filter((a) => a.id !== selected.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {named(a)}
                  </option>
                ))}
            </Select>
          </Field>
          {data.comparison && <Compare comparison={data.comparison} activities={data.activities} />}
        </Card>
      )}
    </Page>
  );
}

const RANGES = [
  { key: "daily", name: "Daily", unit: "days", label: (day: string) => formatDay(day) },
  { key: "weekly", name: "Weekly", unit: "weeks", label: (day: string) => formatDay(day) },
  { key: "monthly", name: "Monthly", unit: "months", label: (day: string) => formatDay(day, { month: "short" }) },
] as const;

function Details({ data, activity }: { data: InsightsDto; activity?: ActivityInfo }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("daily");
  const [measure, setMeasure] = useState<"count" | "amount">("count");
  const { charts } = data;
  const { months } = charts;
  const chosen = RANGES.find((r) => r.key === range)!;
  const amountName = activity ? measureLabel(activity.trackingType) : null;
  const showAmount = measure === "amount" && amountName !== null;
  const duration = activity?.trackingType === "DURATION";
  const buckets: (Bucket & { trend?: number | null })[] = charts[range];
  const value = (bucket: Bucket) => {
    if (!showAmount) return bucket.count;
    if (bucket.amount === null) return null;
    return Math.round((duration ? bucket.amount / 60 : bucket.amount) * 10) / 10;
  };
  const series = [
    { key: "value", name: showAmount ? `${amountName}${duration ? " (min)" : ""}` : "Entries", color: PRIMARY },
    ...(range === "weekly" && !showAmount ? [{ key: "trend", name: "4-week average", color: SECOND, line: true }] : []),
  ];
  const complete = buckets.filter((b) => !b.partial && charts.firstDay !== null && b.key >= charts.firstDay);
  const average = complete.length ? complete.reduce((sum, b) => sum + b.count, 0) / complete.length : null;
  const busiest = (kind: "hour" | "day", counts: number[], name: (i: number) => string) => {
    const max = Math.max(...counts);
    const tied = counts.filter((c) => c === max).length > 1;
    return tied ? `No single busiest ${kind}.` : `Busiest ${kind}: ${name(counts.indexOf(max))} (${times(max)}).`;
  };
  const trend = charts.weekly.flatMap((w) => (w.trend === null ? [] : [w.trend]));
  const round = (n: number) => Math.round(n * 10) / 10;

  return (
    <>
      <Heatmap title="Activity" heatmap={charts.heatmap} />

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Over time</h2>
        <Segmented value={range} onChange={setRange} options={RANGES.map((r) => [r.key, r.name])} />
        {amountName && (
          <Segmented
            value={measure}
            onChange={setMeasure}
            options={[
              ["count", "Entries"],
              ["amount", amountName],
            ]}
          />
        )}
        <Bars
          label={`${chosen.name} ${series[0].name}`}
          series={series}
          data={buckets.map((b) => ({ label: chosen.label(b.key), value: value(b), trend: b.trend }))}
        />
        <p className="text-sm text-muted-foreground">
          {average === null
            ? `No complete ${chosen.unit} of tracking yet.`
            : `${round(average)} entries on average over ${complete.length} complete ${chosen.unit}.`}{" "}
          The last bar is still in progress.
          {range === "weekly" && trend.length > 1 && ` Four-week average: ${round(trend[0])} then, ${round(trend.at(-1)!)} now.`}
        </p>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold">This month and last</h2>
        <p>
          {times(months.current)} in the first {months.days} {months.days === 1 ? "day" : "days"} of this month;{" "}
          {times(months.previousSameDays)} in the same days last month ({times(months.previousFull)} in all of it).
        </p>
        <p className="text-sm text-muted-foreground">
          {months.change === null
            ? months.reason
            : months.change === 0
              ? "No change."
              : `${Math.abs(months.change)}% ${months.change > 0 ? "more" : "fewer"}.`}
        </p>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold">Time of day</h2>
        <Bars
          label="Entries by hour of day"
          series={[{ key: "value", name: "Entries", color: PRIMARY }]}
          data={charts.hours.map((count, hour) => ({ label: String(hour).padStart(2, "0"), value: count }))}
        />
        <p className="text-sm text-muted-foreground">
          {busiest("hour", charts.hours, formatHour)}
        </p>
      </Card>

      <Card className="flex flex-col gap-2">
        <h2 className="font-semibold">Day of week</h2>
        <Bars
          label="Entries by day of week"
          series={[{ key: "value", name: "Entries", color: PRIMARY }]}
          data={charts.weekdays.map((count, i) => ({ label: WEEKDAYS[i].slice(0, 3), value: count }))}
        />
        <p className="text-sm text-muted-foreground">
          {busiest("day", charts.weekdays, (i) => WEEKDAYS[i])}
        </p>
      </Card>
    </>
  );
}

function Compare({ comparison, activities }: { comparison: Comparison; activities: ActivityInfo[] }) {
  const { a, b, from, to, withA, withoutA } = comparison;
  const first = activities.find((x) => x.id === a)!.name;
  const second = activities.find((x) => x.id === b)!.name;
  const share = (group: { days: number; withB: number }) =>
    `${Math.round((group.withB / group.days) * 100)}% (${group.withB} of ${group.days})`;

  return (
    <>
      {from && (
        <>
          <Bars
            label={`Weekly entries of ${first} and ${second}`}
            series={[
              { key: "a", name: first, color: PRIMARY },
              { key: "b", name: second, color: SECOND },
            ]}
            data={comparison.weekly.map((w) => ({ label: formatDay(w.key), a: w.a, b: w.b }))}
          />
          <p className="text-sm">
            {formatDay(from)} – {formatDay(to!)} ({comparison.days} days): {first} on {comparison.daysA} days, {second} on{" "}
            {comparison.daysB}, both on {comparison.both}. Purple is {first}, amber is {second}.
          </p>
        </>
      )}
      {withA && withoutA && (
        <>
          <p>
            {second} was logged on {share(withA)} of days with {first}, and on {share(withoutA)} of days without it.
          </p>
          {withA.ratingB !== null && withoutA.ratingB !== null && (
            <p>
              Average {second} rating: {Math.round(withA.ratingB * 10) / 10} on days with {first},{" "}
              {Math.round(withoutA.ratingB * 10) / 10} on days without.
            </p>
          )}
          <p className="text-sm text-muted-foreground">This shows what was recorded together, not that one causes the other.</p>
        </>
      )}
      {comparison.note && <p className="text-sm text-muted-foreground">{comparison.note}</p>}
    </>
  );
}
