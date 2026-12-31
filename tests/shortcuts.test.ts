import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as homeRoute } from "@/app/api/home/route";
import { POST as logRoute } from "@/app/api/shortcuts/log/route";
import { DELETE as revokeRoute } from "@/app/api/shortcuts/tokens/[id]/route";
import { POST as issueRoute } from "@/app/api/shortcuts/tokens/route";
import { getDb } from "@/lib/db";
import { issueEnrollmentCode } from "@/lib/enrollment";
import { resetRateLimits } from "@/lib/server/rate-limit";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const db = getDb();
const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation", "PushSubscription" CASCADE',
  );

let owner: TestOwner;
let walk: string;
let water: string;
let secret: string;
let categoryId: string;

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
const asOwner = () => ({ origin: ORIGIN, cookie: owner.cookie });

async function issue(activityId: string) {
  const response = await issueRoute(post("/api/shortcuts/tokens", { activityId, name: "Tag" }, asOwner()));
  return { status: response.status, ...((await response.json()) as { id: string; token: string }) };
}

const tap = (token: string, body: object, headers = {}) =>
  logRoute(post("/api/shortcuts/log", body, { authorization: `Bearer ${token}`, ...headers }));

beforeAll(async () => {
  await wipe();
  owner = await createOwner();
  const style = { icon: "⭐", color: "#8b5cf6" };
  categoryId = (await db.category.create({ data: { name: "Open", ...style } })).id;
  const make = async (name: string, extra = {}) =>
    (await db.activity.create({ data: { categoryId, name, ...style, ...extra } })).id;
  walk = await make("walk");
  water = await make("water", { trackingType: "COUNTER", defaultValue: 250 });
  secret = await make("secret", { isPrivate: true });
});

beforeEach(() => resetRateLimits());

afterAll(async () => {
  await wipe();
  await db.$disconnect();
});

describe("Shortcut tokens", () => {
  it("stores only a hash and logs once however often a request is retried", async () => {
    const { token, status } = await issue(walk);
    expect(status).toBe(201);
    expect(JSON.stringify(await db.automationToken.findMany())).not.toContain(token);

    const body = { requestId: "2025-03-12T09:00:00-123456", source: "NFC" };
    const retries = await Promise.all([tap(token, body), tap(token, body), tap(token, body)]);
    expect(retries.map((r) => r.status).sort()).toEqual([200, 200, 201]);
    const again = await tap(token, body);
    expect(await again.json()).toEqual({ status: "already logged" });
    const logs = await db.activityLog.findMany({ where: { activityId: walk } });
    expect(logs).toHaveLength(1);
    expect(logs[0].source).toBe("NFC");
    // Reissuing does not turn a retry into a second entry.
    expect((await tap((await issue(walk)).token, body)).status).toBe(200);
    expect((await tap(token, { requestId: "another-tap" })).status).toBe(201);
  });

  it("is write-only and scoped to its activity", async () => {
    const { token } = await issue(water);
    expect((await tap(token, { requestId: "request-1", activityId: walk })).status).toBe(403);
    expect((await tap(token, { requestId: "request-2" })).status).toBe(201);
    expect(Number((await db.activityLog.findFirstOrThrow({ where: { activityId: water } })).value)).toBe(250);
    expect((await tap(token, { requestId: "request-3", notes: "x" })).status).toBe(400);
    expect((await tap(token, { requestId: "request-4", durationSeconds: 5 })).status).toBe(422);
    const read = new Request(`${ORIGIN}/api/home`, { headers: { authorization: `Bearer ${token}` } });
    expect((await homeRoute(read)).status).toBe(401);
  });

  it("accepts the token only as a bearer header, over HTTPS", async () => {
    const { token } = await issue(walk);
    const body = { requestId: "request-url" };
    expect((await logRoute(post(`/api/shortcuts/log?token=${token}`, body))).status).toBe(401);
    expect((await logRoute(post("/api/shortcuts/log", body, asOwner()))).status).toBe(401);
    expect((await tap("rhythm_wrong", body)).status).toBe(401);
    process.env.BETTER_AUTH_URL = "https://rhythm.invalid";
    expect((await tap(token, body, { "x-forwarded-proto": "http" })).status).toBe(403);
    process.env.BETTER_AUTH_URL = ORIGIN;
  });

  it("stops at once when revoked", async () => {
    const { token, id } = await issue(walk);
    const request = new Request(`${ORIGIN}/api/shortcuts/tokens/${id}`, { method: "DELETE", headers: asOwner() });
    expect((await revokeRoute(request, { params: Promise.resolve({ id }) })).status).toBe(200);
    expect((await tap(token, { requestId: "after-revoke" })).status).toBe(401);
  });

  it("blocks private and archived targets, re-judged on every request", async () => {
    expect((await issue(secret)).status).toBe(404); // locked: it does not exist
    const { token } = await issue(walk);
    const attempt = async () => (await tap(token, { requestId: randomUUID() })).status;
    const changes = [
      [() => db.activity.update({ where: { id: walk }, data: { isPrivate: true } }), { isPrivate: false }],
      [() => db.activity.update({ where: { id: walk }, data: { isArchived: true } }), { isArchived: false }],
    ] as const;
    for (const [change, undo] of changes) {
      await change();
      expect(await attempt()).toBe(404);
      await db.activity.update({ where: { id: walk }, data: undo });
    }
    await db.category.update({ where: { id: categoryId }, data: { isPrivate: true } });
    expect(await attempt()).toBe(404);
    await db.category.update({ where: { id: categoryId }, data: { isPrivate: false } });
    expect(await attempt()).toBe(201);
  });

  it("is rate limited", async () => {
    const { token } = await issue(walk);
    const statuses = [];
    for (let i = 0; i < 31; i++) statuses.push((await tap(token, { requestId: "same-request" })).status);
    expect(statuses.at(-1)).toBe(429);
    expect(statuses.filter((s) => s === 429)).toHaveLength(1);
  });

  it("is removed by owner recovery", async () => {
    await issueEnrollmentCode(db, { recover: true });
    expect(await db.automationToken.count()).toBe(0);
  });
});
