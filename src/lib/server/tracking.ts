// Server only. All tracking reads and writes. Every function takes the request's
// Access; while locked, private rows behave exactly like rows that do not exist.
import { getDb } from "@/lib/db";
import { AccessError, visibleActivityWhere, type Access } from "@/lib/server/access";
import { zonedDayStart } from "@/lib/time-zone";
import {
  valueError,
  type ActivityCreate,
  type ActivityDetailDto,
  type ActivityDto,
  type ActivityUpdate,
  type CatalogDto,
  type CategoryCreate,
  type CategoryDto,
  type CategoryUpdate,
  type HomeDto,
  type LogCreate,
  type LogDto,
  type LogRestore,
  type LogUpdate,
  type OrderUpdate,
  type PrivateDetails,
  type TrackingType,
} from "@/lib/tracking/schemas";
import type { Activity, ActivityLog, Category, LogSource, Prisma } from "@/generated/prisma/client";

const RECENT_LOGS = 30;

const notFound = () => new AccessError(404, "Not found");
const order = [{ sortOrder: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies Prisma.ActivityOrderByWithRelationInput[];

export const visibleCategoryWhere = (includePrivate: boolean): Prisma.CategoryWhereInput =>
  includePrivate ? {} : { isPrivate: false };

export const activityScope = (includePrivate: boolean): Prisma.ActivityWhereInput => ({
  ...visibleActivityWhere(includePrivate),
  deletedAt: null,
});

function assertMayMakePrivate(access: Access, isPrivate: boolean | undefined) {
  if (isPrivate && !access.includePrivate) throw new AccessError(403, "Unlock private content first");
}

function toCategory(c: Category): CategoryDto {
  const { id, name, icon, color, isPrivate, isArchived } = c;
  return { id, name, icon, color, isPrivate, isArchived };
}

/** `isPrivate` is the row's own flag; inherited privacy is applied by the query. */
function toActivity(a: Activity): ActivityDto {
  const { id, categoryId, name, icon, color, trackingType, unit, isPrivate, isFavorite, isArchived } = a;
  const defaultValue = a.defaultValue === null ? null : Number(a.defaultValue);
  return { id, categoryId, name, icon, color, trackingType, unit, defaultValue, isPrivate, isFavorite, isArchived };
}

export function toLog(log: ActivityLog, includePrivate: boolean): LogDto {
  const metadata = log.metadata as { privateDetails?: PrivateDetails } | null;
  return {
    id: log.id,
    activityId: log.activityId,
    occurredAt: log.occurredAt.toISOString(),
    value: log.value === null ? null : Number(log.value),
    durationSeconds: log.durationSeconds,
    notes: log.notes,
    privateDetails: includePrivate ? (metadata?.privateDetails ?? null) : null,
    deleted: log.deletedAt !== null,
    version: log.version,
  };
}

export async function getHome(access: Access, now = new Date()): Promise<HomeDto> {
  const db = getDb();
  const activities = await db.activity.findMany({
    where: {
      AND: [activityScope(access.includePrivate), { isArchived: false, category: { isArchived: false } }],
    },
    include: { category: { select: { isPrivate: true } } },
    orderBy: order,
  });
  const ids = activities.map((a) => a.id);
  const today = { deletedAt: null, occurredAt: { gte: zonedDayStart(now, access.timeZone) } };
  const [todays, latest, todayCount] = await Promise.all([
    db.activityLog.groupBy({
      by: ["activityId"],
      where: { ...today, activityId: { in: ids } },
      _count: { _all: true },
      _sum: { value: true, durationSeconds: true },
    }),
    db.activityLog.groupBy({
      by: ["activityId"],
      where: { deletedAt: null, activityId: { in: ids } },
      _max: { occurredAt: true },
    }),
    // A general statistic: it follows the "exclude private" setting.
    db.activityLog.count({ where: { ...today, activity: activityScope(access.includePrivateInStats) } }),
  ]);
  const todayById = new Map(todays.map((row) => [row.activityId, row]));
  const latestById = new Map(latest.map((row) => [row.activityId, row._max.occurredAt]));

  return {
    timeZone: access.timeZone,
    todayCount,
    unlocked: access.includePrivate,
    showLockedNotice: !access.includePrivate && !access.discreetMode,
    activities: activities.map((activity) => {
      const row = todayById.get(activity.id);
      const sum = activity.trackingType === "DURATION" ? row?._sum.durationSeconds : row?._sum.value;
      const summed = activity.trackingType === "COUNTER" || activity.trackingType === "DURATION";
      return {
        ...toActivity(activity),
        ordinary: !activity.isPrivate && !activity.category.isPrivate,
        todayCount: row?._count._all ?? 0,
        todayTotal: summed && sum != null ? Number(sum) : null,
        lastOccurredAt: latestById.get(activity.id)?.toISOString() ?? null,
      };
    }),
  };
}

export async function getCatalog(access: Access): Promise<CatalogDto> {
  const db = getDb();
  const [categories, activities] = await Promise.all([
    db.category.findMany({
      where: { ...visibleCategoryWhere(access.includePrivate), deletedAt: null },
      orderBy: order,
    }),
    db.activity.findMany({ where: activityScope(access.includePrivate), orderBy: order }),
  ]);
  return {
    unlocked: access.includePrivate,
    categories: categories.map(toCategory),
    activities: activities.map(toActivity),
  };
}

async function findCategory(access: Access, id: string): Promise<Category> {
  const category = await getDb().category.findFirst({
    where: { ...visibleCategoryWhere(access.includePrivate), id, deletedAt: null },
  });
  if (!category) throw notFound();
  return category;
}

async function findActivity(access: Access, id: string): Promise<Activity> {
  const activity = await getDb().activity.findFirst({ where: { AND: [activityScope(access.includePrivate), { id }] } });
  if (!activity) throw notFound();
  return activity;
}

export async function getActivityDetail(access: Access, id: string): Promise<ActivityDetailDto> {
  const activity = await findActivity(access, id);
  const category = await getDb().category.findUniqueOrThrow({ where: { id: activity.categoryId } });
  const logs = await getDb().activityLog.findMany({
    where: { activityId: id, deletedAt: null },
    orderBy: [{ occurredAt: "desc" }, { id: "desc" }],
    take: RECENT_LOGS,
  });
  return {
    timeZone: access.timeZone,
    unlocked: access.includePrivate,
    activity: { ...toActivity(activity), ordinary: !activity.isPrivate && !category.isPrivate },
    logs: logs.map((log) => toLog(log, access.includePrivate)),
  };
}

/** Repeating a create with the same client id returns the row already made. */
export async function createCategory(access: Access, input: CategoryCreate): Promise<CategoryDto> {
  const db = getDb();
  if (input.id && (await db.category.count({ where: { id: input.id } }))) {
    return toCategory(await findCategory(access, input.id));
  }
  assertMayMakePrivate(access, input.isPrivate);
  const last = await db.category.aggregate({ _max: { sortOrder: true } });
  return toCategory(await db.category.create({ data: { ...input, sortOrder: (last._max.sortOrder ?? -1) + 1 } }));
}

export async function updateCategory(access: Access, id: string, input: CategoryUpdate): Promise<CategoryDto> {
  await findCategory(access, id);
  assertMayMakePrivate(access, input.isPrivate);
  return toCategory(await getDb().category.update({ where: { id }, data: input }));
}

function assertDefault(type: TrackingType, value: number | null | undefined) {
  if (value === null || value === undefined) return;
  const error = valueError(type, value);
  if (error) throw new AccessError(422, `Default: ${error}`);
}

export async function createActivity(access: Access, input: ActivityCreate): Promise<ActivityDto> {
  const db = getDb();
  if (input.id && (await db.activity.count({ where: { id: input.id } }))) {
    return toActivity(await findActivity(access, input.id));
  }
  await findCategory(access, input.categoryId);
  assertMayMakePrivate(access, input.isPrivate);
  assertDefault(input.trackingType, input.defaultValue);
  const last = await db.activity.aggregate({ _max: { sortOrder: true } });
  return toActivity(await db.activity.create({ data: { ...input, sortOrder: (last._max.sortOrder ?? -1) + 1 } }));
}

export async function updateActivity(access: Access, id: string, input: ActivityUpdate): Promise<ActivityDto> {
  const current = await findActivity(access, id);
  if (input.categoryId) await findCategory(access, input.categoryId);
  assertMayMakePrivate(access, input.isPrivate);
  const type = input.trackingType ?? current.trackingType;
  if (type !== current.trackingType && (await getDb().activityLog.count({ where: { activityId: id } }))) {
    throw new AccessError(409, "The type cannot change once there are logs");
  }
  const stored = current.defaultValue === null ? null : Number(current.defaultValue);
  assertDefault(type, input.defaultValue === undefined ? stored : input.defaultValue);
  // A goal's units follow the type, and so do a weekly reminder's.
  if (type !== current.trackingType) {
    await getDb().goal.deleteMany({ where: { activityId: id } });
    await getDb().reminder.deleteMany({ where: { activityId: id, kind: "WEEKLY_TARGET" } });
  }
  return toActivity(await getDb().activity.update({ where: { id }, data: input }));
}

/**
 * Reorder the listed rows within the slots they already occupy, so rows the
 * caller cannot see (locked private ones) keep their places.
 */
export async function reorder(access: Access, { kind, ids }: OrderUpdate): Promise<void> {
  if (new Set(ids).size !== ids.length) throw new AccessError(400, "Invalid ids");
  await getDb().$transaction(async (tx) => {
    const args = { select: { id: true, sortOrder: true }, orderBy: order };
    const visibleArgs = { select: { id: true } };
    const [all, visible] =
      kind === "activities"
        ? [
            await tx.activity.findMany(args),
            await tx.activity.findMany({ ...visibleArgs, where: activityScope(access.includePrivate) }),
          ]
        : [
            await tx.category.findMany(args),
            await tx.category.findMany({ ...visibleArgs, where: visibleCategoryWhere(access.includePrivate) }),
          ];
    const allowed = new Set(visible.map((row) => row.id));
    if (!ids.every((id) => allowed.has(id))) throw notFound();

    const moving = new Set(ids);
    let next = 0;
    const result = all.map((row) => (moving.has(row.id) ? ids[next++] : row.id));
    const current = new Map(all.map((row) => [row.id, row.sortOrder]));
    for (const [sortOrder, id] of result.entries()) {
      if (current.get(id) === sortOrder) continue;
      if (kind === "activities") await tx.activity.update({ where: { id }, data: { sortOrder } });
      else await tx.category.update({ where: { id }, data: { sortOrder } });
    }
  });
}

function assertOccurredAt(at: Date) {
  if (at.getUTCFullYear() < 1970 || at.getTime() > Date.now() + 5 * 60_000) {
    throw new AccessError(422, "The time cannot be in the future or before 1970");
  }
}

/**
 * Idempotent on the client's id: a retry returns the saved row (even if it has
 * since been undone) and never creates a second one.
 */
export async function createLog(
  access: Access,
  input: LogCreate,
  source: LogSource = "APP",
): Promise<{ log: LogDto; created: boolean }> {
  const db = getDb();
  const activity = await findActivity(access, input.activityId);
  const replay = async () => {
    const existing = await db.activityLog.findUnique({ where: { id: input.id } });
    if (!existing) return null;
    if (existing.activityId !== activity.id) throw new AccessError(409, "This log id is already used");
    return { log: toLog(existing, access.includePrivate), created: false };
  };
  const saved = await replay();
  if (saved) return saved;

  const type = activity.trackingType;
  const isDuration = type === "DURATION";
  if ((isDuration ? input.value : input.durationSeconds) !== undefined) {
    throw new AccessError(422, isDuration ? "Send durationSeconds for durations" : "Only durations take seconds");
  }
  let amount = isDuration ? input.durationSeconds : input.value;
  if (type !== "EVENT") {
    amount ??= activity.defaultValue === null ? undefined : Number(activity.defaultValue);
    if (amount === undefined) throw new AccessError(422, "Enter a value: this activity has no default");
  }
  if (amount !== undefined) {
    const error = valueError(type, amount);
    if (error) throw new AccessError(422, error);
  }

  const details = Object.fromEntries(Object.entries(input.privateDetails ?? {}).filter(([, v]) => v));
  const hasDetails = Object.keys(details).length > 0;
  if (hasDetails) assertMayMakePrivate(access, true);

  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  assertOccurredAt(occurredAt);

  try {
    const log = await db.activityLog.create({
      data: {
        id: input.id,
        activityId: activity.id,
        occurredAt,
        source,
        value: isDuration ? null : (amount ?? null),
        durationSeconds: isDuration ? amount : null,
        notes: input.notes || null,
        metadata: hasDetails ? { privateDetails: details } : undefined,
      },
    });
    return { log: toLog(log, access.includePrivate), created: true };
  } catch (error) {
    // Two copies of one request racing: the loser returns the winner's row.
    const raced = await replay();
    if (raced) return raced;
    throw error;
  }
}

// Sync conflict rules:
// - A mutation id is applied once; repeats change nothing.
// - Deleting always wins and leaves a tombstone (deletedAt).
// - An edit applies only to the live version it was made from, so it can neither
//   overwrite a newer change nor bring back a deleted entry.
// - Only a restore clears a tombstone, and only the one made by its own delete
//   with nothing changed since.

async function findLog(access: Access, id: string) {
  const log = await getDb().activityLog.findFirst({
    where: { id, activity: activityScope(access.includePrivate) },
    include: { activity: { select: { trackingType: true } } },
  });
  if (!log) throw notFound();
  return log;
}

export type MutationResult = LogDto & {
  /** The version this mutation produced, for rebasing changes queued after it. */
  appliedVersion: number;
};

const result = (log: ActivityLog, access: Access, appliedVersion = log.version): MutationResult => ({
  ...toLog(log, access.includePrivate),
  appliedVersion,
});

async function replayed(access: Access, logId: string, mutationId: string): Promise<MutationResult | null> {
  const applied = await getDb().appliedMutation.findUnique({ where: { id: mutationId } });
  if (!applied) return null;
  if (applied.logId !== logId) throw new AccessError(409, "This mutation id is already used");
  return result(await findLog(access, logId), access, applied.version);
}

/** Change one row if it still matches `where`, recording the mutation id with it. */
async function applyOnce(
  access: Access,
  id: string,
  mutationId: string,
  where: Prisma.ActivityLogWhereInput,
  data: Prisma.ActivityLogUpdateManyMutationInput,
  conflict: string,
): Promise<MutationResult> {
  const stale = new Error("stale");
  try {
    const log = await getDb().$transaction(async (tx) => {
      const { count } = await tx.activityLog.updateMany({ where: { ...where, id }, data });
      if (!count) throw stale;
      const row = await tx.activityLog.findUniqueOrThrow({ where: { id } });
      await tx.appliedMutation.create({ data: { id: mutationId, logId: id, version: row.version } });
      return row;
    });
    return result(log, access);
  } catch (error) {
    // Another copy of this request may have won.
    const done = await replayed(access, id, mutationId);
    if (done) return done;
    if (error !== stale) throw error;
    const current = await findLog(access, id);
    throw new AccessError(409, current.deletedAt ? "This entry was deleted" : conflict, {
      current: toLog(current, access.includePrivate),
    });
  }
}

export async function updateLog(access: Access, id: string, input: LogUpdate): Promise<MutationResult> {
  const log = await findLog(access, id);
  const done = await replayed(access, id, input.mutationId);
  if (done) return done;

  const type = log.activity.trackingType;
  const isDuration = type === "DURATION";
  if ((isDuration ? input.value : input.durationSeconds) !== undefined) {
    throw new AccessError(422, isDuration ? "Send durationSeconds for durations" : "Only durations take seconds");
  }
  const data: Prisma.ActivityLogUpdateManyMutationInput = {};
  const amount = isDuration ? input.durationSeconds : input.value;
  if (amount !== undefined) {
    const error = valueError(type, amount);
    if (error) throw new AccessError(422, error);
    if (isDuration) data.durationSeconds = amount;
    else data.value = amount;
  }
  if (input.occurredAt) {
    data.occurredAt = new Date(input.occurredAt);
    assertOccurredAt(data.occurredAt);
  }
  if (input.notes !== undefined) data.notes = input.notes || null;
  if (input.privateDetails) {
    assertMayMakePrivate(access, true);
    const details = Object.fromEntries(Object.entries(input.privateDetails).filter(([, v]) => v));
    data.metadata = { ...(log.metadata as Prisma.JsonObject | null), privateDetails: details };
  }
  // Writing even an unchanged row bumps the version, which is harmless.
  data.updatedAt = new Date();
  return applyOnce(
    access,
    id,
    input.mutationId,
    { version: input.baseVersion, deletedAt: null },
    data,
    "This entry changed somewhere else",
  );
}

/** Soft delete (also Undo of a new log). Safe to repeat. */
export async function deleteLog(access: Access, id: string, mutationId?: string): Promise<MutationResult> {
  const log = await findLog(access, id);
  if (mutationId) {
    const done = await replayed(access, id, mutationId);
    if (done) return done;
  }
  if (log.deletedAt) return result(log, access);
  if (!mutationId) {
    return result(await getDb().activityLog.update({ where: { id }, data: { deletedAt: new Date() } }), access);
  }
  try {
    return await applyOnce(access, id, mutationId, { deletedAt: null }, { deletedAt: new Date() }, "Not deleted");
  } catch (error) {
    // Deleted by someone else in between: the wish is met.
    const current = await findLog(access, id);
    if (current.deletedAt) return result(current, access);
    throw error;
  }
}

export async function restoreLog(access: Access, id: string, input: LogRestore): Promise<MutationResult> {
  const log = await findLog(access, id);
  const done = await replayed(access, id, input.mutationId);
  if (done) return done;
  if (!log.deletedAt) return result(log, access);
  const deletion = await getDb().appliedMutation.findFirst({ where: { id: input.deletionId, logId: id } });
  const conflict = "Undo is no longer possible for this entry";
  if (!deletion) throw new AccessError(409, conflict);
  return applyOnce(access, id, input.mutationId, { version: deletion.version }, { deletedAt: null }, conflict);
}
