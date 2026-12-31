// All five rules against a fake clock and a mock push transport.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as pushRoute, POST as subscribeRoute } from "@/app/api/push/route";
import { PUT as reminderRoute } from "@/app/api/reminders/[id]/route";
import { getDb } from "@/lib/db";
import type { Access } from "@/lib/server/access";
import { sendTest, type PushResult, type PushTransport } from "@/lib/server/push";
import { listReminders, saveReminder } from "@/lib/server/reminders";
import { createLog, deleteLog, updateActivity, updateLog } from "@/lib/server/tracking";
import type { ReminderSave, TrackingType } from "@/lib/tracking/schemas";
import { MAX_ATTEMPTS, runReminders } from "@/worker/run";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const zone = "America/New_York";
const locked: Access = { includePrivate: false, includePrivateInStats: false, discreetMode: false, timeZone: zone };
const unlocked: Access = { ...locked, includePrivate: true };
const db = getDb();
const at = (iso: string) => new Date(iso);

const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation", "PushSubscription" CASCADE',
  );

let owner: TestOwner;
let categoryId: string;
let secretCategory: string;
let pushes: string[] = [];
let answer: (endpoint: string) => PushResult = () => "sent";
const transport: PushTransport = async ({ endpoint }) => {
  pushes.push(endpoint);
  return answer(endpoint);
};
/** Runs a pass at this instant and returns how many pushes went out. */
const tick = async (iso: string) => (await runReminders(at(iso), transport)).sent;

async function activity(trackingType: TrackingType = "EVENT", category = categoryId) {
  const data = { categoryId: category, name: "synthetic", icon: "⭐", color: "#8b5cf6", trackingType };
  return (await db.activity.create({ data })).id;
}

/** Saved on 1 March unless a later `since` is given. */
async function remind(activityId: string, rule: Partial<ReminderSave>, since = "2025-03-01T00:00:00Z") {
  const id = randomUUID();
  const input = { activityId, kind: "RECURRING" as const, time: "09:00", enabled: true, weekdays: [1, 2, 3, 4, 5, 6, 7], ...rule };
  await saveReminder(unlocked, id, input, at(since));
  return id;
}

const log = async (activityId: string, occurredAt: string, extra = {}) =>
  (await createLog(unlocked, { id: randomUUID(), activityId, occurredAt, ...extra })).log;

beforeAll(async () => {
  await wipe();
  owner = await createOwner();
  await db.ownerSettings.update({ where: { userId: "owner" }, data: { timeZone: zone } });
  categoryId = (await db.category.create({ data: { name: "Open", icon: "⭐", color: "#8b5cf6" } })).id;
  const closed = { name: "Closed", icon: "⭐", color: "#8b5cf6", isPrivate: true };
  secretCategory = (await db.category.create({ data: closed })).id;
});

beforeEach(async () => {
  await db.reminder.deleteMany();
  await db.pushSubscription.deleteMany();
  await db.pushSubscription.create({ data: { endpoint: "https://push.invalid/phone", p256dh: "k", auth: "a" } });
  pushes = [];
  answer = () => "sent";
});

afterAll(async () => {
  await wipe();
  await db.$disconnect();
});

describe("reminder rules", () => {
  it("sends a scheduled reminder once, on its date", async () => {
    await remind(await activity(), { kind: "SCHEDULED", date: "2025-03-12", time: "22:00" });
    expect(await tick("2025-03-12T01:59:00Z")).toBe(0); // 21:59 on the 11th
    expect(await tick("2025-03-13T01:59:00Z")).toBe(0);
    expect(await tick("2025-03-13T02:00:00Z")).toBe(1);
    expect(await tick("2025-03-13T02:01:00Z")).toBe(0);
    expect(await tick("2025-03-14T02:00:00Z")).toBe(0);
  });

  it("repeats on chosen weekdays at the same wall time across daylight saving", async () => {
    await remind(await activity(), { weekdays: [6, 1] }); // Saturday and Monday
    expect(await tick("2025-03-08T13:59:00Z")).toBe(0);
    expect(await tick("2025-03-08T14:00:00Z")).toBe(1); // 09:00 EST
    expect(await tick("2025-03-09T13:00:00Z")).toBe(0); // Sunday
    expect(await tick("2025-03-10T13:00:00Z")).toBe(1); // 09:00 EDT
  });

  it("handles skipped and repeated clock times once each", async () => {
    await remind(await activity(), { time: "02:30" });
    expect(await tick("2025-03-09T07:29:00Z")).toBe(0);
    expect(await tick("2025-03-09T07:30:00Z")).toBe(1); // 02:30 does not exist: 03:30 EDT
    await db.reminder.deleteMany();
    await remind(await activity(), { time: "01:30" });
    expect(await tick("2025-11-02T05:30:00Z")).toBe(1); // first 01:30
    expect(await tick("2025-11-02T06:30:00Z")).toBe(0); // second 01:30
  });

  it("drops what is too late, catches up across midnight, and ignores times before saving", async () => {
    const id = await activity();
    await remind(id, { time: "23:00" });
    expect(await tick("2025-03-13T05:00:00Z")).toBe(1); // 01:00, two hours late
    await db.reminder.deleteMany();
    await remind(id, {});
    expect(await tick("2025-03-12T19:00:00Z")).toBe(0); // six hours late
    await db.reminder.deleteMany();
    await remind(id, {}, "2025-03-12T14:00:00Z"); // saved at 10:00
    expect(await tick("2025-03-12T14:01:00Z")).toBe(0);
    expect(await tick("2025-03-13T13:00:00Z")).toBe(1);
  });

  it("reminds of something missing only if it was not logged that day", async () => {
    const id = await activity();
    await remind(id, { kind: "MISSING", time: "11:00" });
    const entry = await log(id, "2025-03-12T12:00:00Z"); // early
    expect(await tick("2025-03-12T15:00:00Z")).toBe(0);
    await deleteLog(unlocked, entry.id);
    expect(await tick("2025-03-12T15:01:00Z")).toBe(1);
  });

  it("counts days since the last log and follows edits, backfills and deletes", async () => {
    const id = await activity();
    await remind(id, { kind: "ELAPSED", intervalDays: 14 });
    expect(await tick("2025-03-12T13:00:00Z")).toBe(0); // never logged
    const first = await log(id, "2025-03-01T15:00:00Z");
    expect(await tick("2025-03-14T13:00:00Z")).toBe(0);
    // Done early: the date moves with it.
    const early = await log(id, "2025-03-10T15:00:00Z");
    expect(await tick("2025-03-15T13:00:00Z")).toBe(0);
    await deleteLog(unlocked, early.id);
    expect(await tick("2025-03-15T13:00:00Z")).toBe(1);
    // Still overdue, but already reminded.
    expect(await tick("2025-03-16T13:00:00Z")).toBe(0);
    await updateLog(unlocked, first.id, { mutationId: randomUUID(), baseVersion: 1, occurredAt: "2025-03-04T15:00:00Z" });
    expect(await tick("2025-03-17T13:00:00Z")).toBe(0);
    expect(await tick("2025-03-18T13:00:00Z")).toBe(1);
    await log(id, "2025-03-18T12:00:00Z");
    await log(id, "2025-03-05T12:00:00Z"); // an older backfill changes nothing
    expect(await tick("2025-03-31T13:00:00Z")).toBe(0);
    expect(await tick("2025-04-01T13:00:00Z")).toBe(1);
  });

  it("checks the weekly target in the right units", async () => {
    const id = await activity("DURATION");
    await remind(id, { kind: "WEEKLY_TARGET", target: 3600, weekdays: [5], time: "18:00" });
    await log(id, "2025-03-10T12:00:00Z", { durationSeconds: 1800 });
    expect(await tick("2025-03-13T22:00:00Z")).toBe(0); // Thursday
    expect(await tick("2025-03-14T22:00:00Z")).toBe(1);
    await log(id, "2025-03-18T12:00:00Z", { durationSeconds: 3600 });
    expect(await tick("2025-03-21T22:00:00Z")).toBe(0); // met early
  });

  it("skips paused reminders and archived activities, and drops weekly ones on a type change", async () => {
    const id = await activity();
    await remind(id, { enabled: false });
    expect(await tick("2025-03-12T13:00:00Z")).toBe(0);
    await db.reminder.deleteMany();
    await remind(id, {});
    await updateActivity(unlocked, id, { isArchived: true });
    expect(await tick("2025-03-12T13:00:00Z")).toBe(0);
    await remind(id, { kind: "WEEKLY_TARGET", target: 2 });
    await updateActivity(unlocked, id, { isArchived: false, trackingType: "RATING" });
    expect(await db.reminder.count({ where: { kind: "WEEKLY_TARGET" } })).toBe(0);
  });
});

describe("delivery", () => {
  it("sends once with duplicate workers, and again after an edit only for a later time", async () => {
    const id = await activity();
    const reminder = await remind(id, {});
    const runs = await Promise.all([1, 2, 3].map(() => runReminders(at("2025-03-12T13:00:00Z"), transport)));
    expect(runs.reduce((sum, r) => sum + r.sent, 0)).toBe(1);
    expect(pushes).toHaveLength(1);
    const input = { activityId: id, kind: "RECURRING" as const, time: "10:00", weekdays: [3], enabled: true };
    await saveReminder(unlocked, reminder, input, at("2025-03-12T13:05:00Z"));
    expect(await tick("2025-03-12T14:00:00Z")).toBe(1);
  });

  it("retries with backoff a bounded number of times", async () => {
    await remind(await activity(), {});
    answer = () => "failed";
    const minutes = [0, 0.5, 1, 6, 21, 81, 200, 300];
    for (const minute of minutes) await tick(new Date(Date.parse("2025-03-12T13:00:00Z") + minute * 60_000).toISOString());
    expect(pushes).toHaveLength(MAX_ATTEMPTS);
    expect((await db.reminderDelivery.findFirstOrThrow()).status).toBe("FAILED");
  });

  it("recovers a row left claimed by a crashed worker", async () => {
    await remind(await activity(), {});
    await expect(
      runReminders(at("2025-03-12T13:00:00Z"), async () => {
        throw new Error("crash");
      }),
    ).rejects.toThrow("crash");
    expect(await tick("2025-03-12T13:01:00Z")).toBe(0); // still leased
    expect(await tick("2025-03-12T13:03:00Z")).toBe(1);
  });

  it("removes expired subscriptions and still reaches the others", async () => {
    await db.pushSubscription.create({ data: { endpoint: "https://push.invalid/old", p256dh: "k", auth: "a" } });
    await remind(await activity(), {});
    answer = (endpoint) => (endpoint.endsWith("old") ? "gone" : "sent");
    expect(await runReminders(at("2025-03-12T13:00:00Z"), transport)).toEqual({ sent: 1, failed: 0, expired: 1 });
    expect(await db.pushSubscription.count()).toBe(1);
    expect(await sendTest(transport)).toEqual({ sent: 1, failed: 0 });
  });
});

describe("access", () => {
  it("hides reminders of private activities while locked but still delivers them", async () => {
    const id = await activity("EVENT", secretCategory);
    const reminder = await remind(id, {});
    expect(await listReminders(locked)).toEqual([]);
    expect(await listReminders(unlocked)).toHaveLength(1);
    const input = { activityId: id, kind: "RECURRING" as const, time: "10:00", weekdays: [3], enabled: false };
    await expect(saveReminder(locked, reminder, input)).rejects.toMatchObject({ status: 404 });
    await expect(saveReminder(locked, reminder, { ...input, activityId: await activity() })).rejects.toMatchObject({
      status: 404,
    });
    expect(await tick("2025-03-12T13:00:00Z")).toBe(1);
  });

  it("validates routes, requires the owner and exposes only the public key", async () => {
    const send = (method: string, path: string, body?: unknown, cookie = owner.cookie) =>
      new Request(`${ORIGIN}${path}`, {
        method,
        headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const id = randomUUID();
    const context = { params: Promise.resolve({ id }) };
    const body = { activityId: await activity(), kind: "ELAPSED", time: "09:00", enabled: true };
    expect((await reminderRoute(send("PUT", `/api/reminders/${id}`, body), context)).status).toBe(422);
    const valid = { ...body, intervalDays: 3 };
    expect((await reminderRoute(send("PUT", `/api/reminders/${id}`, valid, ""), context)).status).toBe(401);
    expect((await reminderRoute(send("PUT", `/api/reminders/${id}`, valid), context)).status).toBe(200);

    const subscription = { endpoint: "http://push.invalid/x", keys: { p256dh: "k", auth: "a" } };
    expect((await subscribeRoute(send("POST", "/api/push", subscription))).status).toBe(400);

    process.env.VAPID_PUBLIC_KEY = "public-synthetic";
    process.env.VAPID_PRIVATE_KEY = "private-synthetic";
    process.env.VAPID_SUBJECT = "mailto:test@rhythm.invalid";
    const text = await (await pushRoute(send("GET", "/api/push"))).text();
    expect(text).toContain("public-synthetic");
    expect(text).not.toContain("private-synthetic");
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;
    delete process.env.VAPID_SUBJECT;
  });
});
