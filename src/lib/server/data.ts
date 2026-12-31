// Server only. Export and deletion of everything the owner has recorded.
// Callers must hold private access and have just passed a passkey check.
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import type { Prisma } from "@/generated/prisma/client";

export const EXPORT_FORMAT = 1;

const num = (value: Prisma.Decimal | null) => (value === null ? null : Number(value));

/**
 * Portable copy of the tracking data, private and deleted entries included.
 * Columns are listed one by one so that credentials (passkeys, sessions, push
 * subscriptions, token hashes) can never slip in.
 */
export async function exportData() {
  // One snapshot, so a log never refers to an activity the file lacks.
  const [settings, categories, activities, logs, goals, reminders] = await getDb().$transaction(
    async (tx) => [
      await tx.ownerSettings.findUnique({
        where: { userId: OWNER_ID },
        select: { timeZone: true, discreetMode: true, excludePrivateFromStats: true, inactivityLockMinutes: true },
      }),
      await tx.category.findMany({
        select: {
          id: true, name: true, icon: true, color: true, isPrivate: true, isArchived: true,
          sortOrder: true, createdAt: true, updatedAt: true, deletedAt: true,
        },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
      await tx.activity.findMany({
        select: {
          id: true, categoryId: true, name: true, icon: true, color: true, trackingType: true, unit: true,
          defaultValue: true, isPrivate: true, isFavorite: true, isArchived: true, sortOrder: true,
          createdAt: true, updatedAt: true, deletedAt: true,
        },
        orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
      }),
      await tx.activityLog.findMany({
        select: {
          id: true, activityId: true, occurredAt: true, value: true, durationSeconds: true, notes: true,
          metadata: true, source: true, createdAt: true, updatedAt: true, deletedAt: true,
        },
        orderBy: [{ occurredAt: "asc" }, { id: "asc" }],
      }),
      await tx.goal.findMany({ orderBy: { activityId: "asc" } }),
      await tx.reminder.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] }),
    ] as const,
    { isolationLevel: "RepeatableRead", timeout: 60_000 },
  );

  return {
    app: "rhythm",
    format: EXPORT_FORMAT,
    exportedAt: new Date().toISOString(),
    settings,
    categories,
    activities: activities.map((a) => ({ ...a, defaultValue: num(a.defaultValue) })),
    logs: logs.map((log) => ({ ...log, value: num(log.value) })),
    goals: goals.map((g) => ({ ...g, target: num(g.target) })),
    reminders: reminders.map((r) => ({ ...r, target: num(r.target) })),
  };
}

/**
 * Erase all tracking data and settings, and revoke every session, notification
 * subscription and Shortcut token. The account and its passkey stay, so the
 * owner can sign in to an empty app. Queued offline writes cannot bring anything
 * back: they name activities and logs that no longer exist.
 */
export async function deleteAllData(): Promise<void> {
  await getDb().$transaction(
    async (tx) => {
      // TRUNCATE takes exclusive locks: a write racing this waits, then fails.
      await tx.$executeRawUnsafe(
        'TRUNCATE "ActivityLog", "Activity", "Category", "Goal", "Reminder", "ReminderDelivery", ' +
          '"AppliedMutation", "PushSubscription", "AutomationToken", "Verification", "EnrollmentCode"',
      );
      await tx.session.deleteMany();
      await tx.ownerSettings.deleteMany();
      await tx.ownerSettings.create({ data: { userId: OWNER_ID } });
    },
    { timeout: 60_000 },
  );
}
