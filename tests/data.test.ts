import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { getDb } from "@/lib/db";
import { visibleActivityWhere } from "@/lib/server/access";

const db = getDb();
afterAll(() => db.$disconnect());

const style = { icon: "circle", color: "#8b5cf6" };

describe("tracking schema", () => {
  it("hides private activities and everything in a private category", async () => {
    const open = await db.category.create({ data: { name: "Synthetic open", ...style } });
    const hidden = await db.category.create({ data: { name: "Synthetic hidden", isPrivate: true, ...style } });
    await db.activity.createMany({
      data: [
        { categoryId: open.id, name: "visible", ...style },
        { categoryId: open.id, name: "private activity", isPrivate: true, ...style },
        { categoryId: hidden.id, name: "in private category", ...style },
      ],
    });
    const visible = await db.activity.findMany({ where: visibleActivityWhere(false) });
    expect(visible.map((a) => a.name)).toEqual(["visible"]);
    expect(await db.activity.count({ where: visibleActivityWhere(true) })).toBe(3);
  });

  it("tracks versions and an increasing change cursor, including soft deletes", async () => {
    const activity = await db.activity.findFirstOrThrow({ where: { name: "visible" } });
    const log = await db.activityLog.create({
      data: { id: randomUUID(), activityId: activity.id, occurredAt: new Date() },
    });
    const deleted = await db.activityLog.update({ where: { id: log.id }, data: { deletedAt: new Date() } });
    expect(log.version).toBe(1);
    expect(deleted.version).toBe(2);
    expect(deleted.changeSeq > log.changeSeq).toBe(true);
  });

  it("refuses to hard-delete an activity that has logs", async () => {
    await expect(db.activity.deleteMany({ where: { name: "visible" } })).rejects.toThrow();
  });
});

describe("health", () => {
  it("returns 503 without details when the database is not ready", async () => {
    await db.$executeRawUnsafe('ALTER TABLE "OwnerSettings" RENAME TO "OwnerSettings_hidden"');
    try {
      const response = await health();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ status: "unavailable" });
    } finally {
      await db.$executeRawUnsafe('ALTER TABLE "OwnerSettings_hidden" RENAME TO "OwnerSettings"');
    }
  });
});
