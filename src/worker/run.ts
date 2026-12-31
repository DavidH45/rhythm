// One pass of the reminder worker. Safe to run concurrently: each delivery row is
// unique and claimed with a conditional update before anything is sent.
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { toEntry } from "@/lib/insights/stats";
import { dueOccurrence, GRACE_MS } from "@/lib/reminders/rules";
import { webPushTransport, type PushTransport } from "@/lib/server/push";
import { toReminder } from "@/lib/server/reminders";

export const MAX_ATTEMPTS = 5;
const LEASE_MS = 2 * 60 * 1000;
/** Wait after the 1st, 2nd... failed attempt. */
const BACKOFF_MS = [1, 5, 15, 60].map((minutes) => minutes * 60_000);
const KEEP_MS = 90 * 24 * 60 * 60 * 1000;

export type RunResult = { sent: number; failed: number; expired: number };

export async function runReminders(now = new Date(), transport: PushTransport = webPushTransport): Promise<RunResult> {
  const db = getDb();
  const result = { sent: 0, failed: 0, expired: 0 };
  const settings = await db.ownerSettings.findUnique({ where: { userId: OWNER_ID } });
  const timeZone = settings?.timeZone ?? "UTC";
  // Private activities are included: the notification is generic and names nothing.
  const reminders = await db.reminder.findMany({
    where: { enabled: true, activity: { deletedAt: null, isArchived: false, category: { isArchived: false } } },
    include: { activity: { select: { trackingType: true } } },
  });

  for (const reminder of reminders) {
    const logs = await db.activityLog.findMany({
      where: {
        activityId: reminder.activityId,
        deletedAt: null,
        // "Since the last log" needs only that one; the others look at most a week back.
        occurredAt: reminder.kind === "ELAPSED" ? undefined : { gte: new Date(now.getTime() - 10 * 86_400_000) },
      },
      select: { occurredAt: true, value: true, durationSeconds: true },
      orderBy: { occurredAt: "desc" },
      take: reminder.kind === "ELAPSED" ? 1 : undefined,
    });
    const entries = logs.reverse().map((log) => {
      const amount = log.durationSeconds ?? (log.value === null ? null : Number(log.value));
      return toEntry(log.occurredAt, amount, timeZone);
    });
    const rule = { ...toReminder(reminder), activeSince: reminder.activeSince };
    const due = dueOccurrence(rule, reminder.activity.trackingType, entries, timeZone, now);
    if (!due) continue;

    // Lets the push service collapse a resend after a crash between send and save.
    const topic = createHash("sha256").update(`${reminder.id}:${due.key}`).digest("base64url").slice(0, 32);
    for (const target of await db.pushSubscription.findMany()) {
      const key = { reminderId: reminder.id, subscriptionId: target.id, occurrenceKey: due.key };
      // The reminder or subscription may be removed while we work; skip quietly.
      await db.reminderDelivery.createMany({ data: { ...key, nextAttemptAt: now }, skipDuplicates: true }).catch(() => {});
      const claim = await db.reminderDelivery.updateMany({
        where: { ...key, status: "PENDING", attempts: { lt: MAX_ATTEMPTS }, nextAttemptAt: { lte: now } },
        data: { attempts: { increment: 1 }, nextAttemptAt: new Date(now.getTime() + LEASE_MS) },
      });
      if (claim.count !== 1) continue;

      const outcome = await transport(target, topic);
      if (outcome === "gone") {
        await db.pushSubscription.deleteMany({ where: { id: target.id } });
        result.expired++;
      } else if (outcome === "sent") {
        await db.reminderDelivery.updateMany({ where: key, data: { status: "SENT" } });
        result.sent++;
      } else {
        const row = await db.reminderDelivery.findFirst({ where: key, select: { attempts: true } });
        const attempts = row?.attempts ?? MAX_ATTEMPTS;
        await db.reminderDelivery.updateMany({
          where: key,
          data:
            attempts >= MAX_ATTEMPTS
              ? { status: "FAILED" }
              : { nextAttemptAt: new Date(now.getTime() + BACKOFF_MS[attempts - 1]) },
        });
        result.failed++;
      }
    }
  }

  // "Since the last log" rows stay: their key can be months old and must not fire twice.
  await db.reminderDelivery.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - Math.max(KEEP_MS, GRACE_MS)) }, reminder: { kind: { not: "ELAPSED" } } },
  });
  return result;
}
