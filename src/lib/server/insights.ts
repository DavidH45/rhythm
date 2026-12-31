// Server only. Shared by Insights, activity details and (later) reminders.
// Visibility is applied in the query, before anything is counted, and nothing is
// cached, so edits, deletes, sync and settings show on the next request.
import { getDb } from "@/lib/db";
import { AccessError, type Access } from "@/lib/server/access";
import { activityScope } from "@/lib/server/tracking";
import { dayKey } from "@/lib/time-zone";
import { evaluateGoal } from "@/lib/insights/goals";
import { observe } from "@/lib/insights/observations";
import { buildCharts, buildHeatmap, compareActivities, summarize, toEntry } from "@/lib/insights/stats";
import type { ActivityInfo, ActivityStatsDto, Entry, InsightsDto } from "@/lib/insights/types";
import type { GoalDto } from "@/lib/tracking/schemas";
import type { Goal, Prisma } from "@/generated/prisma/client";

export const toGoal = ({ activityId, period, target, intervalDays, enabled }: Goal): GoalDto => ({
  activityId,
  period,
  target: Number(target),
  intervalDays,
  enabled,
});

type Loaded = ActivityInfo & { goal: GoalDto | null; entries: Entry[] };

/** Two queries whatever the range: the activities with goals, then their logs. */
async function load(where: Prisma.ActivityWhereInput, timeZone: string): Promise<Loaded[]> {
  const db = getDb();
  const activities = await db.activity.findMany({
    where,
    include: { goal: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  });
  const logs = await db.activityLog.findMany({
    where: { deletedAt: null, activityId: { in: activities.map((a) => a.id) } },
    select: { activityId: true, occurredAt: true, value: true, durationSeconds: true },
    orderBy: { occurredAt: "asc" },
  });
  const entries = new Map<string, Entry[]>(activities.map((a) => [a.id, []]));
  for (const log of logs) {
    const amount = log.durationSeconds ?? (log.value === null ? null : Number(log.value));
    entries.get(log.activityId)!.push(toEntry(log.occurredAt, amount, timeZone));
  }
  return activities.map(({ id, name, icon, trackingType, unit, isArchived, goal }) => ({
    id,
    name,
    icon,
    trackingType,
    unit,
    isArchived,
    goal: goal && toGoal(goal),
    entries: entries.get(id)!,
  }));
}

const info = ({ id, name, icon, trackingType, unit, isArchived }: Loaded): ActivityInfo => ({
  id,
  name,
  icon,
  trackingType,
  unit,
  isArchived,
});

const status = (a: Loaded, today: string) =>
  a.goal?.enabled ? evaluateGoal(a.goal, a.trackingType, a.entries, today) : null;

/** One activity's own page: follows the session's unlock, like history. */
export async function getActivityStats(access: Access, id: string, now = new Date()): Promise<ActivityStatsDto> {
  const [activity] = await load({ AND: [activityScope(access.includePrivate), { id }] }, access.timeZone);
  if (!activity) throw new AccessError(404, "Not found");
  const today = dayKey(now, access.timeZone);
  return {
    timeZone: access.timeZone,
    activity: info(activity),
    stats: summarize(activity.entries, activity.trackingType, today),
    goal: status(activity, today),
    heatmap: buildHeatmap(activity.entries, today),
  };
}

/** General statistics: private content counts only if the owner allows it. */
export async function getInsights(
  access: Access,
  query: { activity?: string; compare?: string },
  now = new Date(),
): Promise<InsightsDto> {
  const all = await load(activityScope(access.includePrivateInStats), access.timeZone);
  const today = dayKey(now, access.timeZone);
  // An id the caller may not count behaves like one that does not exist.
  const selected = all.find((a) => a.id === query.activity) ?? null;
  const other = selected ? all.find((a) => a.id === query.compare && a !== selected) : undefined;
  const entries = selected ? selected.entries : all.flatMap((a) => a.entries).sort((a, b) => a.at - b.at);
  const type = selected?.trackingType ?? null;
  const current = selected ? [selected] : all.filter((a) => !a.isArchived);
  return {
    timeZone: access.timeZone,
    unlocked: access.includePrivate,
    privateExcluded: access.includePrivate && !access.includePrivateInStats,
    activities: all.map(info),
    selected: selected?.id ?? null,
    stats: summarize(entries, type, today),
    charts: buildCharts(entries, type, today),
    goals: current.flatMap((a) => status(a, today) ?? []),
    observations: observe(current, today),
    comparison:
      selected && other
        ? compareActivities(selected, { id: other.id, entries: other.entries, type: other.trackingType }, today)
        : null,
  };
}
