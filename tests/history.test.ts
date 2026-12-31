import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/lib/db";
import type { Access } from "@/lib/server/access";
import { getCalendar, getHistory } from "@/lib/server/history";
import { addDays, dayKey, dayStart, fromLocalInput, toLocalInput } from "@/lib/time-zone";

const zone = "America/New_York";
const access: Access = { includePrivate: false, includePrivateInStats: false, discreetMode: false, timeZone: zone };
const db = getDb();

const wipe = () => db.$executeRawUnsafe('TRUNCATE "ActivityLog", "Activity", "Category" CASCADE');

// Either side of local midnight, around both 2025 clock changes.
const times = [
  "2025-03-09T04:59:59Z", // Mar 8, 23:59 EST
  "2025-03-09T05:00:00Z", // Mar 9, 00:00 EST
  "2025-03-10T03:59:59Z", // Mar 9, 23:59 EDT
  "2025-03-10T04:00:00Z", // Mar 10, 00:00 EDT
  "2025-11-02T05:30:00Z", // Nov 2, 01:30 EDT
  "2025-11-02T06:30:00Z", // Nov 2, 01:30 EST
  "2025-11-03T04:59:59Z", // Nov 2, 23:59 EST
];

let walk: string;
let other: string;

beforeAll(async () => {
  await wipe();
  const style = { icon: "⭐", color: "#8b5cf6" };
  const category = await db.category.create({ data: { name: "Outdoors", ...style } });
  const make = async (name: string) => (await db.activity.create({ data: { categoryId: category.id, name, ...style } })).id;
  walk = await make("Walk");
  other = await make("Other");
  for (const occurredAt of times) {
    await db.activityLog.create({ data: { id: randomUUID(), activityId: walk, occurredAt: new Date(occurredAt) } });
  }
  await db.activityLog.create({
    data: { id: randomUUID(), activityId: other, occurredAt: new Date(times[0]), notes: "100% sure_thing" },
  });
});

afterAll(wipe);

describe("local days", () => {
  it("handles 23 and 25 hour days", () => {
    const hours = (key: string) => (+dayStart(addDays(key, 1), zone) - +dayStart(key, zone)) / 3_600_000;
    expect(hours("2025-03-09")).toBe(23);
    expect(hours("2025-11-02")).toBe(25);
    expect(dayKey("2025-03-09T04:59:59Z", zone)).toBe("2025-03-08");
    expect(dayKey("2025-03-09T05:00:00Z", zone)).toBe("2025-03-09");
  });

  it("converts form times in the owner's zone", () => {
    expect(toLocalInput("2025-07-01T16:05:00Z", zone)).toBe("2025-07-01T12:05");
    expect(fromLocalInput("2025-07-01T12:05", zone).toISOString()).toBe("2025-07-01T16:05:00.000Z");
    // A skipped time moves forward.
    expect(fromLocalInput("2025-03-09T02:30", zone).toISOString()).toBe("2025-03-09T07:30:00.000Z");
  });

  it("counts calendar days and drills into the same entries", async () => {
    const march = await getCalendar(access, { month: "2025-03", activityId: walk });
    expect(march.days).toEqual({ "2025-03-08": 1, "2025-03-09": 2, "2025-03-10": 1 });
    const november = await getCalendar(access, { month: "2025-11" });
    expect(november.days).toEqual({ "2025-11-02": 3 });
    const day = await getHistory(access, { day: "2025-03-09", activityId: walk });
    expect(day.items.map((i) => i.occurredAt)).toEqual(["2025-03-10T03:59:59.000Z", "2025-03-09T05:00:00.000Z"]);
  });

  it("pages without gaps or repeats and filters by search", async () => {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await getHistory(access, { limit: 3, cursor });
      seen.push(...page.items.map((i) => i.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    expect(new Set(seen).size).toBe(times.length + 1);
    expect(seen).toHaveLength(times.length + 1);

    const count = async (q: string) => (await getHistory(access, { q })).items.length;
    expect(await count("walk")).toBe(times.length);
    expect(await count("outdoors")).toBe(times.length + 1);
    expect(await count("0% sure_")).toBe(1);
    expect(await count("%")).toBe(1);
    await expect(getHistory(access, { cursor: "nonsense" })).rejects.toMatchObject({ status: 400 });
  });
});
