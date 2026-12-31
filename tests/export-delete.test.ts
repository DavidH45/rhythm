import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as dataPost } from "@/app/api/data/route";
import { DELETE as logDelete, PATCH as logPatch } from "@/app/api/logs/[id]/route";
import { POST as logRestore } from "@/app/api/logs/[id]/restore/route";
import { POST as logPost } from "@/app/api/logs/route";
import { POST as privacyPost } from "@/app/api/private/route";
import { getDb } from "@/lib/db";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const db = getDb();
const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation", "PushSubscription" CASCADE',
  );

let owner: TestOwner;

const request = (path: string, method: string, body: unknown, cookie = owner.cookie) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const data = (body: unknown, cookie?: string) => dataPost(request("/api/data", "POST", body, cookie));

async function assertion(path: "/api/data" | "/api/private", cookie = owner.cookie) {
  const route = path === "/api/data" ? dataPost : privacyPost;
  const options = await route(request(path, "POST", { action: "options" }, cookie));
  return owner.device.authenticate(await options.json());
}

async function unlock(cookie = owner.cookie) {
  const response = await assertion("/api/private", cookie);
  expect((await privacyPost(request("/api/private", "POST", { action: "verify", response }, cookie))).status).toBe(200);
}

const style = { icon: "⭐", color: "#8b5cf6" };
const ids = { category: randomUUID(), activity: randomUUID(), log: randomUUID(), deletion: randomUUID() };

beforeAll(async () => {
  await wipe();
  owner = await createOwner();
  await db.category.create({ data: { id: ids.category, name: "Hidden", isPrivate: true, ...style } });
  await db.activity.create({
    data: { id: ids.activity, categoryId: ids.category, name: "secret habit", trackingType: "COUNTER", ...style },
  });
  await db.activityLog.create({
    data: { id: ids.log, activityId: ids.activity, occurredAt: new Date(), value: 2.5, notes: "private words" },
  });
  await db.goal.create({ data: { activityId: ids.activity, period: "WEEKLY", target: 3 } });
  await db.reminder.create({
    data: { id: randomUUID(), activityId: ids.activity, kind: "ELAPSED", timeMinutes: 600, weekdays: [], intervalDays: 2 },
  });
  await db.pushSubscription.create({ data: { endpoint: "https://push.invalid/device", p256dh: "p256-key", auth: "push-auth" } });
  await db.automationToken.create({ data: { activityId: ids.activity, name: "Tag", tokenHash: "stored-token-hash" } });
  await db.ownerSettings.update({ where: { userId: "owner" }, data: { timeZone: "Europe/Paris", discreetMode: true } });
});

afterAll(async () => {
  await wipe();
  await db.$disconnect();
});

describe("export and deletion", () => {
  it("need a session, an unlock, and a fresh passkey check", async () => {
    expect((await data({ action: "options" }, "")).status).toBe(401);
    expect((await data({ action: "options" })).status).toBe(403);
    await unlock();
    // Being unlocked is not enough, and a proof made for unlocking is not reusable.
    const forged = owner.device.authenticate({ challenge: "not-the-challenge" } as never);
    expect((await data({ action: "export", response: forged })).status).toBe(403);
    const response = await assertion("/api/data");
    expect((await data({ action: "export", response })).status).toBe(200);
    expect((await data({ action: "export", response })).status).toBe(403);
  });

  it("exports the tracking data and no credentials", async () => {
    await unlock();
    const response = await data({ action: "export", response: await assertion("/api/data") });
    const text = await response.text();
    const copy = JSON.parse(text);
    expect(copy.settings.timeZone).toBe("Europe/Paris");
    expect(copy.categories).toHaveLength(1);
    expect(copy.activities[0].name).toBe("secret habit");
    expect(copy.logs[0]).toMatchObject({ value: 2.5, notes: "private words" });
    expect(copy.goals[0].target).toBe(3);
    expect(copy.reminders[0].intervalDays).toBe(2);

    const credentials = [
      ...(await db.passkey.findMany()).flatMap((p) => [p.publicKey, p.credentialID]),
      ...(await db.session.findMany()).map((s) => s.token),
      "push.invalid",
      "p256-key",
      "push-auth",
      "stored-token-hash",
    ];
    for (const secret of credentials) expect(text).not.toContain(secret);
  });

  it("deletes everything, and queued writes cannot bring it back", async () => {
    await unlock();
    const other = await owner.signInAgain();
    expect((await data({ action: "delete", response: await assertion("/api/data") })).status).toBe(400);
    expect((await data({ action: "delete", confirm: "delete", response: await assertion("/api/data") })).status).toBe(400);
    expect(await db.activityLog.count()).toBe(1);

    const done = await data({ action: "delete", confirm: "DELETE", response: await assertion("/api/data") });
    expect(done.status).toBe(200);
    for (const table of [db.activityLog, db.activity, db.category, db.goal, db.reminder, db.pushSubscription, db.automationToken, db.session]) {
      expect(await (table as typeof db.session).count()).toBe(0);
    }
    expect((await db.ownerSettings.findUniqueOrThrow({ where: { userId: "owner" } })).timeZone).toBe("UTC");
    expect(await db.passkey.count()).toBe(1);
    expect((await data({ action: "options" }, other)).status).toBe(401);

    // Another device signs in again and replays what it had queued.
    const cookie = await owner.signInAgain();
    await unlock(cookie);
    const context = { params: Promise.resolve({ id: ids.log }) };
    const replays = [
      await logPost(request("/api/logs", "POST", { id: ids.log, activityId: ids.activity, value: 1 }, cookie)),
      await logPatch(request(`/api/logs/${ids.log}`, "PATCH", { mutationId: randomUUID(), baseVersion: 1, value: 9 }, cookie), context),
      await logDelete(request(`/api/logs/${ids.log}?mutation=${ids.deletion}`, "DELETE", undefined, cookie), context),
      await logRestore(request(`/api/logs/${ids.log}/restore`, "POST", { mutationId: randomUUID(), deletionId: ids.deletion }, cookie), context),
    ];
    expect(replays.map((r) => r.status)).toEqual([404, 404, 404, 404]);
    expect(await db.activityLog.count()).toBe(0);
    expect(await db.activity.count()).toBe(0);
  });
});
