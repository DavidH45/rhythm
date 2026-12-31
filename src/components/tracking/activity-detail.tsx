"use client";

import { ActivitySkeleton, StatsSkeleton } from "@/components/skeletons";
import Link from "next/link";
import { useState } from "react";
import { ActivityStats } from "@/components/insights/activity-stats";
import { Page } from "@/components/page";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useResource } from "@/lib/client/api";
import { useDataChanges } from "@/lib/client/changes";
import type { ActivityStatsDto } from "@/lib/insights/types";
import { formatAmount } from "@/lib/tracking/format";
import type { ActivityDetailDto, LogDto } from "@/lib/tracking/schemas";
import { LogForm } from "./log-form";
import { needsValue, useLogger } from "./use-logger";

export function ActivityDetail({ id }: { id: string }) {
  const { data, error, reload } = useResource<ActivityDetailDto>(`/api/activities/${id}`);
  const stats = useResource<ActivityStatsDto>(`/api/activities/${id}/stats`);
  const reloadAll = () => {
    void reload();
    void stats.reload();
  };
  const { log, toast } = useLogger(reloadAll);
  useDataChanges(reloadAll);
  const [form, setForm] = useState(false);

  if (!data) {
    if (!error) return <ActivitySkeleton />;
    return (
      <Page title="Activity">
        <p role="alert">{error}</p>
      </Page>
    );
  }
  const { activity, logs, timeZone, unlocked } = data;
  const when = (entry: LogDto) =>
    new Date(entry.occurredAt).toLocaleString([], { timeZone, dateStyle: "medium", timeStyle: "short" });
  const amount = (entry: LogDto) => {
    const value = entry.durationSeconds ?? entry.value;
    return value === null ? "" : formatAmount(activity.trackingType, activity.unit, value);
  };

  return (
    <Page title={`${activity.icon} ${activity.name}`}>
      {activity.isArchived && <p className="text-muted-foreground">Archived</p>}
      <div className="grid grid-cols-3 gap-2">
        <Button onClick={() => (needsValue(activity) ? setForm(true) : log(activity))}>Log now</Button>
        <Button variant="secondary" onClick={() => setForm(true)}>
          Options
        </Button>
        <Button variant="secondary" asChild>
          <Link href={`/activities/${activity.id}/edit`}>Edit</Link>
        </Button>
      </div>
      {stats.data ? (
        <ActivityStats data={stats.data} />
      ) : (
        stats.error ? <p role="alert">{stats.error}</p> : <StatsSkeleton />
      )}
      <Card>
        <div className="flex items-center justify-between gap-3 pb-2">
          <h2 className="font-semibold">Recent history</h2>
          <Link href={`/history?activity=${activity.id}`} className="inline-flex min-h-11 items-center text-sm text-ring underline">
            All history
          </Link>
        </div>
        {logs.length === 0 && <p className="text-muted-foreground">Never logged.</p>}
        <ul className="flex flex-col divide-y divide-border">
          {logs.map((entry) => (
            <li key={entry.id} className="py-2">
              <div className="flex justify-between gap-3">
                <span>{when(entry)}</span>
                <span className="text-muted-foreground">{amount(entry)}</span>
              </div>
              {entry.notes && <p className="text-sm break-words text-muted-foreground">{entry.notes}</p>}
              {entry.privateDetails && (
                <p className="text-sm break-words text-muted-foreground">
                  🔒{" "}
                  {Object.entries(entry.privateDetails)
                    .map(([key, value]) => `${key}: ${value}`)
                    .join(" · ")}
                </p>
              )}
            </li>
          ))}
        </ul>
      </Card>
      {toast}
      {form && (
        <Sheet title={`Log ${activity.name}`} onClose={() => setForm(false)}>
          <LogForm
            activity={activity}
            unlocked={unlocked}
            timeZone={timeZone}
            onSubmit={(extras) => {
              setForm(false);
              log(activity, extras);
            }}
          />
        </Sheet>
      )}
    </Page>
  );
}
