import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as insightsRoute } from "@/app/api/insights/route";
import { PUT as goalRoute } from "@/app/api/goals/[id]/route";
import { getDb } from "@/lib/db";
import { evaluateGoal } from "@/lib/insights/goals";
import { observe } from "@/lib/insights/observations";
import { compareActivities, compareMonths, summarize, toEntry } from "@/lib/insights/stats";
import type { Access } from "@/lib/server/access";
import { deleteGoal, listGoals, saveGoal } from "@/lib/server/goals";
import { getActivityStats, getInsights } from "@/lib/server/insights";
import { createLog, deleteLog, updateActivity, updateLog } from "@/lib/server/tracking";
import { addDays } from "@/lib/time-zone";
import type { GoalDto, TrackingType } from "@/lib/tracking/schemas";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const zone = "America/New_York";
const locked: Access = { includePrivate: false, includePrivateInStats: false, discreetMode: false, timeZone: zone };
const unlocked: Access = { ...locked, includePrivate: true, includePrivateInStats: true };
const excluding: Access = { ...unlocked, includePrivateInStats: false };
// Wednesday 13:00 in New York, three days after the clocks went forward.
const now = new Date("2025-03-12T17:00:00Z");
const today = "2025-03-12";
const db = getDb();

const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation" CASCADE',
  );

const walkTimes = [
  "2025-02-10T13:00:00Z", // Mon 08:00 EST
  "2025-03-08T13:00:00Z", // Sat 08:00 EST
  "2025-03-09T12:00:00Z", // Sun 08:00 EDT
  "2025-03-10T03:30:00Z", // still Sunday: 23:30 EDT
  "2025-03-12T12:00:00Z", // Wed 08:00 EDT
];

const ids = {} as Record<"walk" | "water" | "run" | "mood" | "empty" | "secret" | "hidden" | "gone", string>;
const lastWalk = randomUUID();
let owner: TestOwner;

beforeAll(async () => {
  await wipe();
  owner = await createOwner();
  const style = { icon: "⭐", color: "#8b5cf6" };
  const open = await db.category.create({ data: { name: "Open", ...style } });
  const closed = await db.category.create({ data: { name: "Closed", isPrivate: true, ...style } });
  const make = async (key: keyof typeof ids, trackingType: TrackingType = "EVENT", extra = {}) => {
    const data = { categoryId: open.id, name: key, trackingType, ...style, ...extra };
    ids[key] = (await db.activity.create({ data })).id;
  };
  await make("walk");
  await make("water", "COUNTER", { unit: "ml" });
  await make("run", "DURATION");
  await make("mood", "RATING");
  await make("empty");
  await make("secret", "EVENT", { categoryId: closed.id });
  await make("hidden", "EVENT", { isPrivate: true });
  await make("gone", "EVENT", { deletedAt: now });

  const log = (activityId: string, at: string, extra = {}) =>
    db.activityLog.create({ data: { id: randomUUID(), activityId, occurredAt: new Date(at), ...extra } });
  for (const [i, at] of walkTimes.entries()) {
    await log(ids.walk, at, i === walkTimes.length - 1 ? { id: lastWalk } : {});
  }
  await log(ids.walk, "2025-03-12T13:00:00Z", { deletedAt: now });
  await log(ids.water, "2025-03-12T12:00:00Z", { value: 250 });
  await log(ids.water, "2025-03-12T14:00:00Z", { value: 500 });
  await log(ids.water, "2025-03-11T14:00:00Z", { value: 100 });
  await log(ids.run, "2025-03-12T12:00:00Z", { durationSeconds: 600 });
  await log(ids.mood, "2025-03-11T12:00:00Z", { value: 4 });
  await log(ids.mood, "2025-03-12T12:00:00Z", { value: 8 });
  for (const id of [ids.secret, ids.hidden, ids.gone]) await log(id, "2025-03-12T15:00:00Z");
});

afterAll(wipe);

const walkEntries = () => walkTimes.map((at) => toEntry(new Date(at), null, zone));
const goal = (period: GoalDto["period"], target: number, intervalDays: number | null = null): GoalDto => ({
  activityId: "a",
  period,
  target,
  intervalDays,
  enabled: true,
});

describe("statistics", () => {
  it("handles no records and one record", async () => {
    const none = (await getActivityStats(locked, ids.empty, now)).stats;
    expect(none).toMatchObject({ lastOccurredAt: null, lifetime: { count: 0, amount: null }, averageIntervalDays: null });
    const one = (await getActivityStats(locked, ids.run, now)).stats;
    expect(one).toMatchObject({ lifetime: { count: 1, amount: 600 }, averageIntervalDays: null, longestGapDays: null, commonHour: null });
  });

  it("uses local days, Monday weeks and calendar months across a clock change", async () => {
    const { stats } = await getActivityStats(locked, ids.walk, now);
    expect([stats.today.count, stats.week.count, stats.month.count, stats.lifetime.count]).toEqual([1, 1, 4, 5]);
    expect(stats.longestGapDays).toBe(26);
    expect(stats.averageIntervalDays).toBeCloseTo(7.49, 2);
    expect(stats.commonHour).toBe(8);
    expect(stats.commonWeekday).toBe(6);
  });

  it("totals amounts and durations and averages ratings", async () => {
    const water = (await getActivityStats(locked, ids.water, now)).stats;
    expect([water.today.amount, water.lifetime.amount]).toEqual([750, 850]);
    expect((await getActivityStats(locked, ids.mood, now)).stats.week).toEqual({ count: 2, amount: 6 });
  });

  it("builds chart series that include missing days", async () => {
    const { charts } = await getInsights(locked, { activity: ids.walk }, now);
    expect(charts.daily).toHaveLength(30);
    expect(charts.daily.slice(-5).map((d) => d.count)).toEqual([1, 2, 0, 0, 1]);
    expect(charts.weekly.at(-2)).toMatchObject({ key: "2025-03-03", count: 3, trend: 1, partial: false });
    expect(charts.weekly.at(-1)).toMatchObject({ key: "2025-03-10", count: 1, trend: null, partial: true });
    expect(charts.monthly.slice(-2).map((m) => m.count)).toEqual([1, 4]);
    expect(charts.heatmap.days["2025-03-09"]).toBe(2);
    expect(charts.months).toMatchObject({ current: 4, previousFull: 1, change: null });
  });

  it("gives no percentage against a zero baseline", () => {
    const entries = ["2025-01-15T12:00:00Z", "2025-03-05T12:00:00Z"].map((at) => toEntry(new Date(at), null, zone));
    const months = compareMonths(entries, today);
    expect(months).toMatchObject({ current: 1, previousSameDays: 0, change: null });
    expect(months.reason).toMatch(/no percentage/);
    expect(summarize([], null, today).lifetime.count).toBe(0);
  });
});

describe("goals", () => {
  const evaluate = (g: GoalDto, on = today) => evaluateGoal(g, "EVENT", walkEntries(), on);

  it("judges daily, weekly and monthly targets on complete periods", () => {
    expect(evaluate(goal("DAILY", 2))).toMatchObject({ current: 1, reached: false, history: { met: 1, total: 30 } });
    expect(evaluate(goal("WEEKLY", 3))).toMatchObject({
      current: 1,
      periodStart: "2025-03-10",
      periodEnd: "2025-03-16",
      history: { met: 1, total: 4 },
    });
    // February is partial: tracking began on the 10th.
    expect(evaluate(goal("MONTHLY", 4))).toMatchObject({ current: 4, reached: true, history: { met: 0, total: 0 } });
  });

  it("judges every-N-days intervals and overdue days", () => {
    expect(evaluate(goal("INTERVAL", 1, 3))).toMatchObject({ dueDay: "2025-03-15", overdueDays: 0, history: { met: 2, total: 3 } });
    expect(evaluate(goal("INTERVAL", 1, 3), "2025-03-20")).toMatchObject({ overdueDays: 5 });
    expect(evaluateGoal(goal("INTERVAL", 1, 3), "EVENT", [], today)).toMatchObject({ dueDay: null, overdueDays: 0 });
  });

  it("sums amounts for counters", async () => {
    await saveGoal(locked, ids.water, { period: "DAILY", target: 700, enabled: true });
    expect((await getActivityStats(locked, ids.water, now)).goal).toMatchObject({ current: 750, reached: true });
  });

  it("validates units and stays off when disabled or removed", async () => {
    await expect(saveGoal(locked, ids.walk, { period: "DAILY", target: 1.5, enabled: true })).rejects.toMatchObject({ status: 422 });
    await expect(saveGoal(locked, ids.walk, { period: "INTERVAL", enabled: true })).rejects.toMatchObject({ status: 422 });
    await saveGoal(locked, ids.walk, { period: "INTERVAL", intervalDays: 3, enabled: false });
    expect((await getActivityStats(locked, ids.walk, now)).goal).toBeNull();
    expect((await getInsights(locked, {}, now)).goals.map((g) => g.activityId)).toEqual([ids.water]);
    await deleteGoal(locked, ids.walk);
    expect((await listGoals(locked)).map((g) => g.activityId)).toEqual([ids.water]);
  });

  it("drops a goal when the tracking type changes", async () => {
    await saveGoal(locked, ids.empty, { period: "DAILY", target: 2, enabled: true });
    await updateActivity(locked, ids.empty, { trackingType: "DURATION" });
    expect((await listGoals(locked)).some((g) => g.activityId === ids.empty)).toBe(false);
  });
});

describe("privacy and deletion", () => {
  const privateIds = () => [ids.secret, ids.hidden, ids.gone];

  it("counts nothing private while locked or excluded", async () => {
    await saveGoal(unlocked, ids.secret, { period: "DAILY", target: 1, enabled: true });
    for (const access of [locked, excluding]) {
      const data = await getInsights(access, { activity: ids.secret, compare: ids.hidden }, now);
      expect(data.selected).toBeNull();
      expect(data.comparison).toBeNull();
      expect(data.stats.today.count).toBe(5);
      expect(data.charts.daily.at(-1)!.count).toBe(5);
      const text = JSON.stringify(data);
      for (const word of ["secret", "hidden", "gone", ...privateIds()]) expect(text).not.toContain(word);
    }
    expect((await getInsights(unlocked, {}, now)).stats.today.count).toBe(7);
    expect((await getInsights(excluding, {}, now)).privateExcluded).toBe(true);
  });

  it("hides private statistics and goals by activity", async () => {
    await expect(getActivityStats(locked, ids.secret, now)).rejects.toMatchObject({ status: 404 });
    await expect(getActivityStats(unlocked, ids.gone, now)).rejects.toMatchObject({ status: 404 });
    await expect(saveGoal(locked, ids.secret, { period: "DAILY", target: 1, enabled: true })).rejects.toMatchObject({ status: 404 });
    await expect(deleteGoal(locked, ids.secret)).rejects.toMatchObject({ status: 404 });
    expect((await listGoals(locked)).some((g) => g.activityId === ids.secret)).toBe(false);
    expect((await getActivityStats(excluding, ids.secret, now)).stats.lifetime.count).toBe(1);
  });
});

describe("changes and observations", () => {
  it("reflects synced edits, deletes and time-zone changes at once", async () => {
    const count = async (access = locked) => (await getActivityStats(access, ids.walk, now)).stats;
    await updateLog(locked, lastWalk, { mutationId: randomUUID(), baseVersion: 1, occurredAt: "2025-03-11T12:00:00Z" });
    expect((await count()).today.count).toBe(0);
    await deleteLog(locked, lastWalk, randomUUID());
    expect((await count()).lifetime.count).toBe(4);
    await createLog(locked, { id: randomUUID(), activityId: ids.walk, occurredAt: "2025-03-12T03:00:00Z" });
    // 23:00 on Tuesday in New York is already Wednesday in London.
    expect((await count()).today.count).toBe(0);
    expect((await count({ ...locked, timeZone: "Europe/London" })).today.count).toBe(1);
  });

  it("describes only what has enough entries", () => {
    expect(observe([], today)).toEqual({ items: [], missing: "Observations appear once you have some activities." });
    const sparse = observe([{ name: "Walk", entries: walkEntries().slice(0, 4) }], today);
    expect(sparse.items).toEqual([]);
    expect(sparse.missing).toMatch(/fewer than 5/);
    // Every Monday for ten weeks, the last one 16 days ago.
    const mondays = Array.from({ length: 10 }, (_, i) =>
      toEntry(new Date(`${addDays("2024-12-23", i * 7)}T15:00:00Z`), null, zone),
    );
    expect(observe([{ name: "Sheets", entries: mondays }], today).items).toEqual([
      "Sheets: 16 days since the last entry; the usual gap is about 7.",
      "Sheets: logged most on Mondays (10 of 10).",
    ]);
  });

  it("compares two activities over the same complete days", () => {
    const at = (day: number) => toEntry(new Date(`${addDays("2025-02-20", day)}T15:00:00Z`), null, zone);
    const a = [0, 2, 4, 6].map(at);
    const b = [0, 2, 5].map(at);
    const result = compareActivities({ id: "a", entries: a }, { id: "b", entries: b, type: "EVENT" }, today);
    expect(result).toMatchObject({ from: "2025-02-20", to: "2025-03-11", days: 20, daysA: 4, daysB: 3, both: 2 });
    expect(result.withA).toMatchObject({ days: 4, withB: 2 });
    expect(result.withoutA).toMatchObject({ days: 16, withB: 1 });
    const short = compareActivities({ id: "a", entries: a }, { id: "b", entries: b, type: "EVENT" }, "2025-02-28");
    expect(short.withA).toBeNull();
    expect(short.note).toMatch(/14 complete days/);
  });
});

describe("routes", () => {
  const request = (path: string, init: RequestInit = {}) => new Request(`${ORIGIN}${path}`, init);

  it("require the owner, the same origin and valid input", async () => {
    expect((await insightsRoute(request("/api/insights"))).status).toBe(401);
    const headers = { cookie: owner.cookie, origin: ORIGIN };
    const ok = await insightsRoute(request("/api/insights", { headers }));
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toContain("no-store");
    expect((await insightsRoute(request("/api/insights?activity=x", { headers }))).status).toBe(400);

    const context = { params: Promise.resolve({ id: ids.walk }) };
    const put = (origin: string, body: unknown) =>
      goalRoute(
        request(`/api/goals/${ids.walk}`, { method: "PUT", headers: { ...headers, origin }, body: JSON.stringify(body) }),
        context,
      );
    const body = { period: "WEEKLY", target: 3, enabled: true };
    expect((await put("https://elsewhere.example", body)).status).toBe(403);
    expect((await put(ORIGIN, { ...body, extra: 1 })).status).toBe(400);
    expect((await put(ORIGIN, body)).status).toBe(200);
  });
});
