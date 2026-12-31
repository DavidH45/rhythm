import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as activityGet, PATCH as activityPatch } from "@/app/api/activities/[id]/route";
import { POST as activityPost } from "@/app/api/activities/route";
import { GET as catalogGet } from "@/app/api/catalog/route";
import { PATCH as categoryPatch } from "@/app/api/categories/[id]/route";
import { POST as categoryPost } from "@/app/api/categories/route";
import { GET as homeGet } from "@/app/api/home/route";
import { DELETE as logDelete } from "@/app/api/logs/[id]/route";
import { POST as logPost } from "@/app/api/logs/route";
import { PUT as orderPut } from "@/app/api/order/route";
import { PATCH as privacyPatch, POST as privacyPost } from "@/app/api/private/route";
import { getDb } from "@/lib/db";
import { withPending } from "@/lib/tracking/format";
import type { CatalogDto, HomeDto } from "@/lib/tracking/schemas";
import { zonedDayStart } from "@/lib/time-zone";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const db = getDb();
let owner: TestOwner;

type Handler = (request: Request, context?: unknown) => Promise<Response>;

async function call(handler: Handler, method: string, body?: unknown, id?: string, cookie = owner.cookie) {
  const response = await handler(
    new Request(`${ORIGIN}/api/test`, {
      method,
      headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: id ?? "" }) },
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, data: (await response.json()) as any };
}

const home = async () => (await call(homeGet, "GET")).data as HomeDto;
const catalog = async () => (await call(catalogGet, "GET")).data as CatalogDto;
const onHome = async (id: string) => (await home()).activities.find((a) => a.id === id)!;
const style = { icon: "⭐", color: "#8b5cf6" };

async function makeActivity(categoryId: string, name: string, extra: object = {}) {
  const result = await call(activityPost, "POST", {
    id: randomUUID(),
    categoryId,
    name,
    trackingType: "EVENT",
    isFavorite: true,
    ...style,
    ...extra,
  });
  expect(result.status).toBe(200);
  return result.data.id as string;
}
const logFor = (activityId: string, extra: object = {}) => ({ id: randomUUID(), activityId, ...extra });

async function unlock() {
  const options = await call(privacyPost as Handler, "POST", { action: "options" });
  const response = owner.device.authenticate(options.data);
  return call(privacyPost as Handler, "POST", { action: "verify", response });
}
const lock = () => call(privacyPost as Handler, "POST", { action: "lock" });

let category: string;
let event: string;
let counter: string;
let duration: string;
let rating: string;

// Other test files expect an empty database, in whatever order they run.
const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation" CASCADE',
  );

beforeAll(async () => {
  await wipe();
  owner = await createOwner();
  category = (await call(categoryPost, "POST", { name: "Synthetic", ...style })).data.id;
  event = await makeActivity(category, "event");
  counter = await makeActivity(category, "counter", { trackingType: "COUNTER", unit: "ml", defaultValue: 250 });
  duration = await makeActivity(category, "duration", { trackingType: "DURATION", defaultValue: 1800 });
  rating = await makeActivity(category, "rating", { trackingType: "RATING" });
});
afterAll(async () => {
  await wipe();
  await db.$disconnect();
});

describe("logging", () => {
  it("saves all four types with defaults and overrides", async () => {
    expect((await call(logPost, "POST", logFor(event))).status).toBe(201);
    expect((await call(logPost, "POST", logFor(counter))).data.value).toBe(250);
    expect((await call(logPost, "POST", logFor(counter, { value: 100.5 }))).data.value).toBe(100.5);
    expect((await call(logPost, "POST", logFor(duration))).data.durationSeconds).toBe(1800);
    const rated = await call(logPost, "POST", logFor(rating, { value: 7, notes: " fine " }));
    expect(rated.data).toMatchObject({ value: 7, notes: "fine", privateDetails: null });
    expect((await onHome(counter)).todayTotal).toBe(350.5);
    expect((await onHome(duration)).todayTotal).toBe(1800);
    expect((await home()).todayCount).toBe(5);
  });

  it("stores true UTC instants whatever the database time zone is", async () => {
    const occurredAt = "2026-01-15T12:00:00.000Z";
    const tap = logFor(event, { occurredAt });
    await call(logPost, "POST", tap);
    const [row] = await db.$queryRaw<{ epoch: number }[]>`
      SELECT EXTRACT(EPOCH FROM "occurredAt")::float8 AS epoch FROM "ActivityLog" WHERE id = ${tap.id}::uuid`;
    expect(row.epoch).toBe(Date.parse(occurredAt) / 1000);
    await call(logDelete, "DELETE", undefined, tap.id);
  });

  it("rejects invalid values without saving", async () => {
    const before = await db.activityLog.count();
    const bad: [string, object][] = [
      [event, { value: 1 }],
      [counter, { value: 0 }],
      [counter, { value: -1 }],
      [counter, { value: 1.0001 }],
      [counter, { durationSeconds: 60 }],
      [duration, { durationSeconds: 1.5 }],
      [duration, { value: 60 }],
      [rating, {}],
      [rating, { value: 0 }],
      [rating, { value: 11 }],
      [rating, { value: 5.5 }],
      [event, { occurredAt: new Date(Date.now() + 3_600_000).toISOString() }],
    ];
    for (const [id, extra] of bad) expect((await call(logPost, "POST", logFor(id, extra))).status).toBe(422);
    expect((await call(logPost, "POST", { activityId: event })).status).toBe(400);
    expect((await call(logPost, "POST", logFor(event, { source: "NFC" }))).status).toBe(400);
    expect((await call(logPost, "POST", logFor(randomUUID()))).status).toBe(404);
    expect((await call(activityPost, "POST", { categoryId: category, name: "x", trackingType: "RATING", defaultValue: 12, ...style })).status).toBe(422);
    expect((await call(activityPatch, "PATCH", { trackingType: "COUNTER" }, event)).status).toBe(409);
    expect(await db.activityLog.count()).toBe(before);
  });

  it("is idempotent on retries but keeps two taps apart", async () => {
    const before = await db.activityLog.count();
    const tap = logFor(event);
    const [a, b] = await Promise.all([call(logPost, "POST", tap), call(logPost, "POST", tap)]);
    const again = await call(logPost, "POST", tap);
    expect([a.status, b.status].sort()).toEqual([200, 201]);
    expect(again.data.id).toBe(tap.id);
    await call(logPost, "POST", logFor(event));
    expect(await db.activityLog.count()).toBe(before + 2);
    expect((await call(logPost, "POST", { ...tap, activityId: counter })).status).toBe(409);
  });

  it("undoes once or twice, and a late retry does not resurrect", async () => {
    const before = (await onHome(event)).todayCount;
    const tap = logFor(event);
    await call(logPost, "POST", tap);
    expect((await call(logDelete, "DELETE", undefined, tap.id)).status).toBe(200);
    expect((await call(logDelete, "DELETE", undefined, tap.id)).status).toBe(200);
    expect((await call(logPost, "POST", tap)).data.deleted).toBe(true);
    expect((await onHome(event)).todayCount).toBe(before);
    expect((await call(logDelete, "DELETE", undefined, "nonsense")).status).toBe(404);
  });

  it("rolls an optimistic tap back by dropping it", async () => {
    const data = await home();
    const tap = { id: randomUUID(), activityId: counter, occurredAt: new Date().toISOString(), amount: 250 };
    const shown = withPending(data, [tap]);
    expect(shown.todayCount).toBe(data.todayCount + 1);
    expect(shown.activities.find((a) => a.id === counter)).toMatchObject({ todayTotal: 600.5, lastOccurredAt: tap.occurredAt });
    expect(withPending(data, [])).toBe(data);
  });

  it("starts each day at midnight in the owner's zone, across DST", () => {
    const start = (iso: string, zone: string) => zonedDayStart(new Date(iso), zone).toISOString();
    expect(start("2026-03-29T12:00:00Z", "Europe/London")).toBe("2026-03-29T00:00:00.000Z");
    expect(start("2026-03-30T12:00:00Z", "Europe/London")).toBe("2026-03-29T23:00:00.000Z");
    expect(start("2026-11-01T20:00:00Z", "America/New_York")).toBe("2026-11-01T04:00:00.000Z");
    expect(start("2026-06-01T23:30:00Z", "Asia/Kolkata")).toBe("2026-06-01T18:30:00.000Z");
  });
});

describe("organising", () => {
  it("keeps order, archive and restore after reload, with history", async () => {
    const ids = [rating, duration, counter, event];
    expect((await call(orderPut, "PUT", { kind: "activities", ids })).status).toBe(200);
    expect((await home()).activities.map((a) => a.id)).toEqual(ids);

    await call(activityPatch, "PATCH", { isArchived: true }, duration);
    expect((await home()).activities.map((a) => a.id)).toEqual([rating, counter, event]);
    expect((await call(activityGet, "GET", undefined, duration)).data.logs).toHaveLength(1);
    await call(activityPatch, "PATCH", { isArchived: false }, duration);
    expect((await home()).activities.map((a) => a.id)).toEqual(ids);

    await call(categoryPatch, "PATCH", { isArchived: true }, category);
    expect((await home()).activities).toEqual([]);
    await call(categoryPatch, "PATCH", { isArchived: false }, category);
  });
});

describe("privacy", () => {
  let secretCategory: string;
  let secret: string;
  let flagged: string;
  let secretLog: string;
  let publicLog: string;

  beforeAll(async () => {
    expect((await unlock()).data.unlocked).toBe(true);
    secretCategory = (await call(categoryPost, "POST", { name: "Hidden", isPrivate: true, ...style })).data.id;
    secret = await makeActivity(secretCategory, "in hidden category");
    flagged = await makeActivity(category, "private flag", { isPrivate: true });
    const tap = logFor(secret);
    secretLog = tap.id;
    await call(logPost, "POST", tap);
    await call(logPost, "POST", logFor(flagged));
    const detailed = logFor(event, { privateDetails: { mood: "synthetic-mood" } });
    publicLog = detailed.id;
    expect((await call(logPost, "POST", detailed)).data.privateDetails).toEqual({ mood: "synthetic-mood" });
    await lock();
  });

  it("shows nothing private while locked, including direct requests", async () => {
    const before = await db.activityLog.count();
    const everything = JSON.stringify([await home(), await catalog(), (await call(activityGet, "GET", undefined, event)).data]);
    for (const leak of [secret, flagged, secretCategory, "Hidden", "private flag", "synthetic-mood"]) {
      expect(everything).not.toContain(leak);
    }
    for (const id of [secret, flagged]) {
      expect((await call(activityGet, "GET", undefined, id)).status).toBe(404);
      expect((await call(activityPatch, "PATCH", { isPrivate: false }, id)).status).toBe(404);
      expect((await call(logPost, "POST", logFor(id))).status).toBe(404);
    }
    expect((await call(logPost, "POST", { id: secretLog, activityId: secret })).status).toBe(404);
    expect((await call(logDelete, "DELETE", undefined, secretLog)).status).toBe(404);
    expect((await call(categoryPatch, "PATCH", { isPrivate: false }, secretCategory)).status).toBe(404);
    expect((await call(activityPost, "POST", { categoryId: secretCategory, name: "x", trackingType: "EVENT", ...style })).status).toBe(404);
    expect((await call(orderPut, "PUT", { kind: "activities", ids: [secret] })).status).toBe(404);
    expect((await call(categoryPost, "POST", { name: "x", isPrivate: true, ...style })).status).toBe(403);
    expect((await call(logPost, "POST", logFor(event, { privateDetails: { note: "x" } }))).status).toBe(403);
    // A retry of an older public log still hides its details.
    expect((await call(logPost, "POST", { id: publicLog, activityId: event })).data.privateDetails).toBeNull();
    expect(await db.activityLog.count()).toBe(before);
  });

  it("keeps hidden rows in place when the visible ones are reordered", async () => {
    const position = async () =>
      (await db.activity.findMany({ orderBy: { sortOrder: "asc" } })).map((a) => a.id).indexOf(secret);
    const before = await position();
    await call(orderPut, "PUT", { kind: "activities", ids: [event, counter, duration, rating] });
    expect(await position()).toBe(before);
  });

  it("applies privacy changes at once", async () => {
    expect((await call(categoryPatch, "PATCH", { isPrivate: true }, category)).status).toBe(403);
    await unlock();
    await call(categoryPatch, "PATCH", { isPrivate: true }, category);
    await lock();
    expect((await home()).activities).toEqual([]);
    expect((await home()).todayCount).toBe(0);
    await unlock();
    await call(categoryPatch, "PATCH", { isPrivate: false }, category);
    await lock();
    expect((await home()).activities).toHaveLength(4);
  });

  it("can leave private entries out of general statistics when unlocked", async () => {
    const publicCount = (await home()).todayCount;
    await unlock();
    expect((await home()).todayCount).toBe(publicCount + 2);
    await call(privacyPatch as Handler, "PATCH", { excludePrivateFromStats: true });
    expect((await home()).todayCount).toBe(publicCount);
    expect((await onHome(secret)).todayCount).toBe(1);
    await lock();
  });

  it("protects privacy settings and offers Discreet Mode", async () => {
    const patch = (body: object) => call(privacyPatch as Handler, "PATCH", body);
    expect((await home()).showLockedNotice).toBe(true);
    expect((await patch({ discreetMode: true })).status).toBe(200);
    expect((await home()).showLockedNotice).toBe(false);
    expect((await patch({ discreetMode: false })).status).toBe(403);
    expect((await patch({ excludePrivateFromStats: false })).status).toBe(403);
    expect((await patch({ inactivityLockMinutes: null })).status).toBe(403);
  });

  it("requires a fresh, valid passkey check bound to one challenge", async () => {
    const post = (body: object) => call(privacyPost as Handler, "POST", body);
    const options = await post({ action: "options" });
    const response = owner.device.authenticate(options.data);
    expect((await post({ action: "verify", response: { ...response, id: "unknown" } })).status).toBe(403);
    // The failed attempt used up the challenge, so a replay fails too.
    expect((await post({ action: "verify", response })).status).toBe(403);
    expect((await home()).unlocked).toBe(false);
  });

  it("relocks on expiry, honouring the inactivity lock and the hard limit", async () => {
    await unlock();
    await call(privacyPatch as Handler, "PATCH", { inactivityLockMinutes: 1 });
    const status = (await unlock()).data;
    expect(status.remainingMs).toBeLessThanOrEqual(60_000);

    // Touch cannot pass 15 minutes from the unlock.
    await db.session.updateMany({
      where: { privateUntil: { not: null } },
      data: { privateSince: new Date(Date.now() - 14.9 * 60_000) },
    });
    const touched = await call(privacyPost as Handler, "POST", { action: "touch" });
    expect(touched.data.remainingMs).toBeLessThanOrEqual(6_000);

    await db.session.updateMany({ where: { privateUntil: { not: null } }, data: { privateUntil: new Date(Date.now() - 1) } });
    expect((await call(activityGet, "GET", undefined, secret)).status).toBe(404);
    // An expired unlock cannot be revived.
    expect((await call(privacyPost as Handler, "POST", { action: "touch" })).data.unlocked).toBe(false);
  });

  it("unlocks only the session that reauthenticated", async () => {
    await unlock();
    const other = await owner.signInAgain();
    expect((await call(activityGet, "GET", undefined, secret, other)).status).toBe(404);
    expect((await call(activityGet, "GET", undefined, secret)).status).toBe(200);
  });
});
