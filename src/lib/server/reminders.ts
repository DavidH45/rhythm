// Server only. A reminder is visible and editable exactly when its activity is.
import { getDb } from "@/lib/db";
import { AccessError, type Access } from "@/lib/server/access";
import { activityScope } from "@/lib/server/tracking";
import { reminderError, type ReminderDto, type ReminderSave } from "@/lib/tracking/schemas";
import type { Reminder } from "@/generated/prisma/client";

export const toReminder = (row: Reminder): ReminderDto => ({
  id: row.id,
  activityId: row.activityId,
  kind: row.kind,
  time: [Math.floor(row.timeMinutes / 60), row.timeMinutes % 60].map((n) => String(n).padStart(2, "0")).join(":"),
  date: row.date ?? undefined,
  weekdays: row.weekdays.length ? row.weekdays : undefined,
  intervalDays: row.intervalDays ?? undefined,
  target: row.target === null ? undefined : Number(row.target),
  enabled: row.enabled,
});

const notFound = () => new AccessError(404, "Not found");

export async function listReminders(access: Access): Promise<ReminderDto[]> {
  const rows = await getDb().reminder.findMany({
    where: { activity: activityScope(access.includePrivate) },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map(toReminder);
}

/** A hidden reminder answers like a missing one and cannot be overwritten. */
async function assertVisible(access: Access, id: string): Promise<boolean> {
  const row = await getDb().reminder.findUnique({ where: { id }, select: { activityId: true } });
  if (!row) return false;
  const visible = await getDb().activity.count({
    where: { AND: [activityScope(access.includePrivate), { id: row.activityId }] },
  });
  if (!visible) throw notFound();
  return true;
}

/** Create or replace. Only the fields the kind uses are kept. */
export async function saveReminder(access: Access, id: string, input: ReminderSave, now = new Date()): Promise<ReminderDto> {
  const db = getDb();
  await assertVisible(access, id);
  const activity = await db.activity.findFirst({
    where: { AND: [activityScope(access.includePrivate), { id: input.activityId }] },
    select: { trackingType: true },
  });
  if (!activity) throw notFound();
  const error = reminderError(activity.trackingType, input);
  if (error) throw new AccessError(422, error);

  const { kind } = input;
  const [hours, minutes] = input.time.split(":").map(Number);
  const data = {
    activityId: input.activityId,
    kind,
    timeMinutes: hours * 60 + minutes,
    date: kind === "SCHEDULED" ? input.date! : null,
    weekdays: kind === "SCHEDULED" || kind === "ELAPSED" ? [] : [...new Set(input.weekdays)].sort(),
    intervalDays: kind === "ELAPSED" ? input.intervalDays! : null,
    target: kind === "WEEKLY_TARGET" ? input.target! : null,
    enabled: input.enabled,
    activeSince: now,
  };
  const [, row] = await db.$transaction([
    // A changed rule starts afresh; activeSince keeps past times from firing again.
    db.reminderDelivery.deleteMany({ where: { reminderId: id } }),
    db.reminder.upsert({ where: { id }, create: { id, ...data }, update: data }),
  ]);
  return toReminder(row);
}

export async function deleteReminder(access: Access, id: string): Promise<void> {
  if (await assertVisible(access, id)) await getDb().reminder.deleteMany({ where: { id } });
}
