// The real outbox against the real route handlers: only the network is faked.
import "fake-indexeddb/auto";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as activityPost } from "@/app/api/activities/route";
import { PATCH as activityPatch } from "@/app/api/activities/[id]/route";
import { POST as categoryPost } from "@/app/api/categories/route";
import { GET as calendarGet } from "@/app/api/history/calendar/route";
import { GET as historyGet } from "@/app/api/history/route";
import { GET as homeGet } from "@/app/api/home/route";
import { DELETE as logDelete, PATCH as logPatch } from "@/app/api/logs/[id]/route";
import { POST as logRestorePost } from "@/app/api/logs/[id]/restore/route";
import { POST as logPost } from "@/app/api/logs/route";
import { GET as offlineGet } from "@/app/api/offline/route";
import { POST as privacyPost } from "@/app/api/private/route";
import { localDb } from "@/lib/client/db";
import * as sync from "@/lib/client/sync";
import { getDb } from "@/lib/db";
import { offlineView, pendingCreates } from "@/lib/tracking/outbox";
import type { CalendarDto, HistoryDto, HomeDto, OfflineSnapshot } from "@/lib/tracking/schemas";
import { createOwner, ORIGIN, type TestOwner } from "./owner";

const db = getDb();
let owner: TestOwner;
let cookie: string;

type Handler = (request: Request, context?: unknown) => Promise<Response>;
const routes: [RegExp, Partial<Record<string, unknown>>][] = [
  [/^\/api\/logs$/, { POST: logPost }],
  [/^\/api\/logs\/([^/]+)$/, { PATCH: logPatch, DELETE: logDelete }],
  [/^\/api\/logs\/([^/]+)\/restore$/, { POST: logRestorePost }],
  [/^\/api\/offline$/, { GET: offlineGet }],
  [/^\/api\/home$/, { GET: homeGet }],
  [/^\/api\/history$/, { GET: historyGet }],
  [/^\/api\/history\/calendar$/, { GET: calendarGet }],
  [/^\/api\/private$/, { POST: privacyPost }],
  [/^\/api\/categories$/, { POST: categoryPost }],
  [/^\/api\/activities$/, { POST: activityPost }],
  [/^\/api\/activities\/([^/]+)$/, { PATCH: activityPatch }],
];

/** "lost" handles the request but drops the reply. */
let network: "up" | "down" | "lost" = "up";
let redirected = "";

async function serve(input: string, init: RequestInit = {}) {
  if (network === "down") throw new TypeError("offline");
  const url = new URL(input, ORIGIN);
  const method = init.method ?? "GET";
  for (const [pattern, handlers] of routes) {
    const match = url.pathname.match(pattern);
    if (!match) continue;
    const response = await (handlers[method] as Handler)(
      new Request(url, { method, body: init.body, headers: { cookie, origin: ORIGIN, "content-type": "application/json" } }),
      { params: Promise.resolve({ id: match[1] ?? "" }) },
    );
    if (network === "lost") throw new TypeError("reply lost");
    return response;
  }
  throw new Error(`No route for ${method} ${url.pathname}`);
}

async function request<T>(path: string, method = "GET", body?: unknown) {
  const response = await serve(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: (await response.json()) as T };
}

const wipe = () =>
  db.$executeRawUnsafe(
    'TRUNCATE "ActivityLog", "Activity", "Category", "User", "Session", "Passkey", "Verification", "EnrollmentCode", "AppliedMutation" CASCADE',
  );

const style = { icon: "⭐", color: "#8b5cf6" };
let category: string;
let water: string;
let secret: string;

beforeAll(async () => {
  vi.stubGlobal("fetch", serve);
  vi.stubGlobal("window", { location: { replace: (url: string) => (redirected = url) }, dispatchEvent: () => true });
  await wipe();
  owner = await createOwner();
  cookie = owner.cookie;
  category = (await request<{ id: string }>("/api/categories", "POST", { name: "Synthetic", ...style })).data.id;
  const make = async (name: string, extra: object) =>
    (await request<{ id: string }>("/api/activities", "POST", { categoryId: category, name, ...style, isFavorite: true, ...extra }))
      .data.id;
  water = await make("water", { trackingType: "COUNTER", defaultValue: 250, unit: "ml" });
  secret = await make("plain", { trackingType: "EVENT" });
});

afterAll(async () => {
  vi.unstubAllGlobals();
  await wipe();
});

beforeEach(async () => {
  network = "up";
  cookie = owner.cookie;
  redirected = "";
  await sync.clearLocal();
  await db.$executeRawUnsafe('TRUNCATE "ActivityLog", "AppliedMutation"');
});

async function tap(activityId = water, extra: object = {}) {
  const id = randomUUID();
  await sync.queueCreate({ id, activityId, occurredAt: new Date().toISOString(), value: activityId === water ? 250 : undefined, ...extra });
  return id;
}
const rows = () => db.activityLog.findMany({ orderBy: { createdAt: "asc" } });
const row = (id: string) => db.activityLog.findUnique({ where: { id } });
const queued = () => sync.outboxEntries();
const ref = (id: string, version = 1, activityId = water) => ({ id, activityId, version });
const snapshot = async () => (await localDb.snapshot.get("current")) as OfflineSnapshot;
const onHome = async (id = water) => (await request<HomeDto>("/api/home")).data.activities.find((a) => a.id === id)!;

describe("offline queue", () => {
  it("logs, edits and undoes offline, then syncs exactly once", async () => {
    await sync.syncNow();
    network = "down";
    const first = await tap(water, { notes: "typed offline" });
    const second = await tap();
    await sync.flush();
    await sync.queueUpdate(ref(first), { value: 400 });
    await sync.removeLog(ref(second));
    expect(await rows()).toHaveLength(0);

    // What a reload offline would show.
    const view = offlineView(await snapshot(), await queued());
    expect(view.todayCount).toBe(1);
    expect(view.logs.map((l) => [l.id, l.value, l.sync])).toEqual([[first, 400, "pending"]]);
    expect(view.activities.find((a) => a.id === water)!.todayTotal).toBe(400);

    network = "up";
    await sync.syncNow();
    await sync.syncNow();
    expect(await queued()).toEqual([]);
    const saved = await rows();
    // Replay stopped at the first entry, so the undone log was never sent.
    expect(saved.filter((r) => !r.deletedAt).map((r) => [r.id, Number(r.value), r.notes])).toEqual([
      [first, 400, "typed offline"],
    ]);
    expect(saved.filter((r) => r.deletedAt).map((r) => r.id)).toEqual([]);
    expect(await row(second)).toBeNull();
    expect(await onHome()).toMatchObject({ todayCount: 1, todayTotal: 400 });
    expect((await request<HistoryDto>("/api/history")).data.items.map((i) => i.id)).toEqual([first]);
    const { days } = (await request<CalendarDto>(`/api/history/calendar?month=${new Date().toISOString().slice(0, 7)}`)).data;
    expect(Object.values(days)).toEqual([1]);
  });

  it("drops a log undone before any upload, and Undo of that brings it back", async () => {
    network = "down";
    const id = await tap();
    const undo = await sync.removeLog(ref(id));
    expect(await queued()).toEqual([]);
    await undo();
    expect(pendingCreates(await queued())).toHaveLength(1);
    await sync.removeLog(ref(id));
    network = "up";
    await sync.flush();
    expect(await rows()).toHaveLength(0);
  });

  it("undoes after upload, and undoes a synced deletion", async () => {
    const id = await tap();
    await sync.flush();
    const undo = await sync.removeLog(ref(id));
    await sync.flush();
    expect((await row(id))!.deletedAt).not.toBeNull();
    await undo();
    await sync.flush();
    expect((await row(id))!.deletedAt).toBeNull();
    expect(await queued()).toEqual([]);
  });

  it("undoes an unsent deletion without touching the server", async () => {
    const id = await tap();
    await sync.flush();
    network = "down";
    const undo = await sync.removeLog(ref(id));
    await undo();
    expect(await queued()).toEqual([]);
  });

  it("applies each mutation once when a reply is lost", async () => {
    await sync.syncNow();
    const id = await tap();
    network = "lost";
    await sync.flush();
    network = "up";
    await sync.flush();
    expect(await rows()).toHaveLength(1);

    await sync.queueUpdate(ref(id), { value: 300 });
    network = "lost";
    await sync.flush();
    // A further edit while the first one's fate is unknown builds on it.
    await sync.queueUpdate(ref(id), { value: 500 });
    expect(await queued()).toHaveLength(2);
    network = "up";
    await sync.flush();
    expect(await queued()).toEqual([]);
    expect(await row(id)).toMatchObject({ version: 3 });
    expect(Number((await row(id))!.value)).toBe(500);
    expect((await snapshot()).logs[0]).toMatchObject({ value: 500, version: 3 });
  });

  it("never lets an old edit bring back a deleted entry", async () => {
    const id = await tap();
    await sync.flush();
    network = "down";
    await sync.queueUpdate(ref(id), { value: 999 });
    network = "up";
    // Deleted on another device.
    await request(`/api/logs/${id}?mutation=${randomUUID()}`, "DELETE");
    await sync.flush();
    const [entry] = await queued();
    expect(entry).toMatchObject({ status: "conflict", error: "This entry was deleted" });
    expect(entry.currentVersion).toBeUndefined();
    await sync.applyAnyway(entry.seq!);
    await sync.flush();
    expect((await row(id))!.deletedAt).not.toBeNull();
    expect(Number((await row(id))!.value)).toBe(250);
    await sync.discard(id);
    expect(await queued()).toEqual([]);
  });

  it("reports a concurrent edit and re-applies it only when asked; deleting wins", async () => {
    const id = await tap();
    await sync.flush();
    await request(`/api/logs/${id}`, "PATCH", { mutationId: randomUUID(), baseVersion: 1, value: 111 });
    await sync.queueUpdate(ref(id), { value: 222 });
    const later = await tap();
    await sync.flush();
    // The conflict holds back only its own log.
    expect(await row(later)).not.toBeNull();
    const [entry] = await queued();
    expect(entry).toMatchObject({ status: "conflict", currentVersion: 2 });
    expect(Number((await row(id))!.value)).toBe(111);
    await sync.applyAnyway(entry.seq!);
    await sync.flush();
    expect(Number((await row(id))!.value)).toBe(222);

    // A deletion made from a stale copy still applies, and a repeat is harmless.
    await request(`/api/logs/${id}`, "PATCH", { mutationId: randomUUID(), baseVersion: 3, value: 5 });
    await sync.removeLog(ref(id));
    await sync.flush();
    expect((await row(id))!.deletedAt).not.toBeNull();
    expect((await request(`/api/logs/${id}`, "DELETE")).status).toBe(200);
  });

  it("will not undo a deletion once something else has happened", async () => {
    const id = await tap();
    await sync.flush();
    const deletionId = randomUUID();
    await request(`/api/logs/${id}?mutation=${deletionId}`, "DELETE");
    const restore = (from: string) => request(`/api/logs/${id}/restore`, "POST", { mutationId: randomUUID(), deletionId: from });
    expect((await restore(randomUUID())).status).toBe(409);
    expect((await restore(deletionId)).status).toBe(200);
    await request(`/api/logs/${id}?mutation=${randomUUID()}`, "DELETE");
    expect((await restore(deletionId)).status).toBe(409);
    // A replayed old deletion does not delete the restored entry again.
    const other = await tap();
    await sync.flush();
    const old = randomUUID();
    await request(`/api/logs/${other}?mutation=${old}`, "DELETE");
    await request(`/api/logs/${other}/restore`, "POST", { mutationId: randomUUID(), deletionId: old });
    await request(`/api/logs/${other}?mutation=${old}`, "DELETE");
    expect((await row(other))!.deletedAt).toBeNull();
  });

  it("pauses on an expired session and resumes after signing in", async () => {
    await sync.syncNow();
    cookie = await owner.signInAgain();
    await db.session.deleteMany({});
    await tap();
    await tap();
    await sync.flush();
    expect(redirected).toBe("/sign-in");
    expect(await snapshot()).toBeUndefined();
    expect((await queued()).map((e) => e.status)).toEqual(["pending", "pending"]);
    expect(await rows()).toHaveLength(0);
    cookie = owner.cookie = await owner.signInAgain();
    await sync.syncNow();
    expect(await rows()).toHaveLength(2);
  });

  it("keeps a queued log for an activity that is now private and locked, and stores nothing private", async () => {
    const unlock = async () => {
      const options = await request("/api/private", "POST", { action: "options" });
      const response = owner.device.authenticate(options.data as never);
      expect((await request("/api/private", "POST", { action: "verify", response })).status).toBe(200);
    };
    await unlock();
    const noted = await tap(water, { notes: "kept off the device" });
    await sync.flush();
    await request(`/api/logs/${noted}`, "PATCH", { mutationId: randomUUID(), baseVersion: 1, privateDetails: { mood: "hush" } });
    network = "down";
    const id = await tap(secret);
    network = "up";
    await request(`/api/activities/${secret}`, "PATCH", { isPrivate: true });

    // The snapshot is built as if locked, even during an unlock.
    await sync.refreshSnapshot();
    const stored = JSON.stringify(await localDb.snapshot.toArray());
    for (const word of ["plain", secret, "hush", "kept off the device"]) expect(stored).not.toContain(word);

    await request("/api/private", "POST", { action: "lock" });
    await sync.syncNow();
    expect(await row(id)).toBeNull();
    expect((await queued())[0]).toMatchObject({ logId: id, status: "failed" });

    await unlock();
    await sync.syncNow();
    expect(await row(id)).not.toBeNull();
    expect(await queued()).toEqual([]);

    await request(`/api/logs/${id}`, "PATCH", { mutationId: randomUUID(), baseVersion: 1, notes: "private note" });
    expect((await request<HistoryDto>("/api/history?q=private")).data.items).toHaveLength(1);
    await request("/api/private", "POST", { action: "lock" });
    expect((await request<HistoryDto>("/api/history?q=private")).data.items).toEqual([]);
    expect((await request<HistoryDto>("/api/history")).data.items.map((i) => i.id)).toEqual([noted]);
    expect((await request(`/api/logs/${id}`, "PATCH", { mutationId: randomUUID(), baseVersion: 2, value: 1 })).status).toBe(404);
    await unlock();
    await request(`/api/activities/${secret}`, "PATCH", { isPrivate: false });
    await request("/api/private", "POST", { action: "lock" });
  });
});
