// Server only. History and calendar queries. Both use the same visibility and
// filters, so a day's count always matches what opening the day shows.
import { getDb } from "@/lib/db";
import { AccessError, type Access } from "@/lib/server/access";
import { activityScope, getHome, toLog } from "@/lib/server/tracking";
import { addDays, dayKey, dayStart } from "@/lib/time-zone";
import type { CalendarDto, CalendarQuery, HistoryDto, HistoryQuery, OfflineSnapshot } from "@/lib/tracking/schemas";
import type { Prisma } from "@/generated/prisma/client";

const PAGE = 50;
const OFFLINE_DAYS = 30;
const OFFLINE_LOGS = 500;

type Filters = Pick<HistoryQuery, "activityId" | "categoryId" | "q">;

/** Search covers notes and names, never private details. */
function filterWhere(access: Access, { activityId, categoryId, q }: Filters): Prisma.ActivityLogWhereInput {
  const contains = q ? { contains: q.replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const } : null;
  return {
    deletedAt: null,
    activity: { AND: [activityScope(access.includePrivate), activityId ? { id: activityId } : {}, categoryId ? { categoryId } : {}] },
    ...(contains && {
      OR: [{ notes: contains }, { activity: { name: contains } }, { activity: { category: { name: contains } } }],
    }),
  };
}

/** Newest first, keyed on (occurredAt, id) so new entries never shift a page. */
export async function getHistory(access: Access, query: HistoryQuery): Promise<HistoryDto> {
  const and: Prisma.ActivityLogWhereInput[] = [filterWhere(access, query)];
  if (query.day) {
    and.push({
      occurredAt: { gte: dayStart(query.day, access.timeZone), lt: dayStart(addDays(query.day, 1), access.timeZone) },
    });
  }
  if (query.cursor) {
    const [time, id] = query.cursor.split("_");
    const at = new Date(time);
    if (Number.isNaN(at.getTime()) || !/^[0-9a-f-]{36}$/i.test(id ?? "")) throw new AccessError(400, "Invalid cursor");
    and.push({ OR: [{ occurredAt: { lt: at } }, { occurredAt: at, id: { lt: id } }] });
  }
  const limit = query.limit ?? PAGE;
  const rows = await getDb().activityLog.findMany({
    where: { AND: and },
    include: { activity: { include: { category: { select: { isPrivate: true } } } } },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: limit + 1,
  });
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    timeZone: access.timeZone,
    unlocked: access.includePrivate,
    nextCursor: rows.length > limit && last ? `${last.occurredAt.toISOString()}_${last.id}` : null,
    items: page.map(({ activity, ...log }) => ({
      ...toLog(log, access.includePrivate),
      activityName: activity.name,
      icon: activity.icon,
      trackingType: activity.trackingType,
      unit: activity.unit,
      categoryId: activity.categoryId,
      ordinary: !activity.isPrivate && !activity.category.isPrivate,
    })),
  };
}

export async function getCalendar(access: Access, query: CalendarQuery, now = new Date()): Promise<CalendarDto> {
  const first = `${query.month}-01`;
  const next = `${addDays(first, 31).slice(0, 7)}-01`;
  const rows = await getDb().activityLog.findMany({
    where: {
      AND: [
        filterWhere(access, query),
        { occurredAt: { gte: dayStart(first, access.timeZone), lt: dayStart(next, access.timeZone) } },
      ],
    },
    select: { occurredAt: true },
  });
  const days: Record<string, number> = {};
  for (const { occurredAt } of rows) {
    const key = dayKey(occurredAt, access.timeZone);
    days[key] = (days[key] ?? 0) + 1;
  }
  return { timeZone: access.timeZone, today: dayKey(now, access.timeZone), days };
}

/**
 * The data the device may keep for offline use. Built as if locked, whatever the
 * session's state, and without notes.
 */
export async function getOfflineSnapshot(access: Access, now = new Date()): Promise<OfflineSnapshot> {
  const locked: Access = { ...access, includePrivate: false, includePrivateInStats: false };
  const home = await getHome(locked, now);
  const logs = await getDb().activityLog.findMany({
    where: {
      deletedAt: null,
      activityId: { in: home.activities.map((a) => a.id) },
      occurredAt: { gte: new Date(now.getTime() - OFFLINE_DAYS * 86_400_000) },
    },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: OFFLINE_LOGS,
  });
  return {
    timeZone: home.timeZone,
    activities: home.activities,
    logs: logs.map((log) => ({ ...toLog(log, false), notes: null })),
  };
}
