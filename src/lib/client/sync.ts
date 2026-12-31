"use client";

// The outbox: every change to an ordinary log is written here first, then
// replayed in order. An entry and its status are one record, so they are always
// saved together.
import { newId } from "@/lib/id";
import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { ApiError, api, sendMutation, type Mutation } from "@/lib/client/api";
import { localDb } from "@/lib/client/db";
import type { MutationResult } from "@/lib/server/tracking";
import { neverApplied, type OutboxEntry } from "@/lib/tracking/outbox";
import type { LogCreate, LogDto, LogUpdate, OfflineSnapshot } from "@/lib/tracking/schemas";

const { outbox, snapshot } = localDb;

const listeners = new Set<(entry: OutboxEntry) => void>();
/** Called after the server accepts an entry. */
export function onSynced(listener: (entry: OutboxEntry) => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const outboxEntries = () => outbox.orderBy("seq").toArray();
const entriesFor = (logId: string) => outbox.where("logId").equals(logId).sortBy("seq");

const fresh = (mutationId: string, logId: string, activityId: string) => ({
  mutationId,
  logId,
  activityId,
  status: "pending" as const,
  attempts: 0,
});

/** `body` must carry the id, time and amount chosen at the moment of the tap. */
export async function queueCreate(body: LogCreate): Promise<void> {
  await outbox.add({ ...fresh(body.id, body.id, body.activityId), op: "create", body });
}

type Target = Pick<LogDto, "id" | "activityId" | "version">;
export type Changes = Pick<LogUpdate, "occurredAt" | "value" | "durationSeconds" | "notes">;

export async function queueUpdate(log: Target, changes: Changes): Promise<void> {
  await localDb.transaction("rw", outbox, async () => {
    const entries = await entriesFor(log.id);
    // Fold into the last change if the server has not seen it; a deletion stays last.
    const target = entries.at(-1);
    if (target && neverApplied(target) && (target.op === "create" || target.op === "update")) {
      await outbox.put({
        ...target,
        status: "pending",
        error: undefined,
        body: { ...target.body, ...changes },
      } as OutboxEntry);
    } else {
      await outbox.add({
        ...fresh(newId(), log.id, log.activityId),
        op: "update",
        body: { baseVersion: log.version, ...changes },
      });
    }
  });
}

/** Queue a deletion (or drop an unsent log). Returns its Undo. */
export async function removeLog(log: Pick<LogDto, "id" | "activityId">): Promise<() => Promise<void>> {
  const deletionId = newId();
  const unsent = await localDb.transaction("rw", outbox, async () => {
    const entries = await entriesFor(log.id);
    const create = entries.find((e) => e.op === "create");
    if (create && neverApplied(create)) {
      await outbox.bulkDelete(entries.map((e) => e.seq!));
      return entries;
    }
    // Deleting wins, so an unresolved edit conflict is moot.
    await outbox.bulkDelete(entries.filter((e) => e.status === "conflict").map((e) => e.seq!));
    await outbox.add({ ...fresh(deletionId, log.id, log.activityId), op: "delete" });
    return null;
  });

  return () =>
    localDb.transaction("rw", outbox, async () => {
      if (unsent) return void (await outbox.bulkAdd(unsent));
      const entry = (await entriesFor(log.id)).find((e) => e.mutationId === deletionId);
      if (entry && neverApplied(entry)) return outbox.delete(entry.seq!);
      await outbox.add({ ...fresh(newId(), log.id, log.activityId), op: "restore", deletionId });
    });
}

/** Drop every unsent change to one log. */
export async function discard(logId: string): Promise<void> {
  await outbox.where("logId").equals(logId).delete();
}

/** Re-apply a conflicting edit on top of the server's current version. */
export async function applyAnyway(seq: number): Promise<void> {
  await localDb.transaction("rw", outbox, async () => {
    const entry = await outbox.get(seq);
    if (entry?.op !== "update" || !entry.currentVersion) return;
    await outbox.put({
      ...entry,
      status: "pending",
      error: undefined,
      body: { ...entry.body, baseVersion: entry.currentVersion },
    });
  });
}

function toMutation(entry: OutboxEntry): Mutation {
  const { logId: id, mutationId } = entry;
  switch (entry.op) {
    case "create":
      return { type: "log.create", body: entry.body };
    case "update":
      return { type: "log.update", id, body: { ...entry.body, mutationId } };
    case "delete":
      return { type: "log.delete", id, mutationId };
    case "restore":
      return { type: "log.restore", id, body: { mutationId, deletionId: entry.deletionId } };
  }
}

async function succeeded(entry: OutboxEntry, result: MutationResult) {
  // A new log starts at version 1; later changes queued behind it build on that.
  const version = entry.op === "create" ? 1 : result.appliedVersion;
  await localDb.transaction("rw", outbox, snapshot, async () => {
    await outbox.delete(entry.seq!);
    for (const next of await entriesFor(entry.logId)) {
      if (next.op === "update") await outbox.put({ ...next, body: { ...next.body, baseVersion: version } });
    }
    const current = await snapshot.get("current");
    if (!current || !current.activities.some((a) => a.id === entry.activityId)) return;
    const logs = current.logs.filter((log) => log.id !== entry.logId);
    const { appliedVersion, ...log } = result;
    void appliedVersion;
    if (!log.deleted) logs.push({ ...log, notes: null, privateDetails: null });
    await snapshot.put({ ...current, logs });
  });
}

/** Returns false when replay must stop: no connection, signed out or a server fault. */
async function send(entry: OutboxEntry): Promise<boolean> {
  try {
    const result = await sendMutation<MutationResult>(toMutation(entry));
    await succeeded(entry, result);
    listeners.forEach((listener) => listener(entry));
    return true;
  } catch (error) {
    const status = error instanceof ApiError ? error.status : -1;
    // Keep the queue; only the cached data goes. Signing in again resumes it.
    if (status === 401) await snapshot.clear();
    if (status === 0 || status === 401 || status === -1) return false;
    const current = (error as ApiError).data?.current as LogDto | undefined;
    await outbox.update(entry.seq!, {
      status: status === 409 ? "conflict" : "failed",
      rejected: status < 500,
      // A locked private activity answers 404; the entry waits rather than being lost.
      error: status === 404 ? "Not available. If it is private, unlock and retry." : (error as ApiError).message,
      currentVersion: current && !current.deleted ? current.version : undefined,
    });
    return status < 500;
  }
}

async function replay(): Promise<void> {
  const tried = new Set<number>();
  const blocked = new Set<string>();
  for (;;) {
    const entry = await localDb.transaction("rw", outbox, async () => {
      for (const next of await outboxEntries()) {
        if (next.status === "conflict") blocked.add(next.logId);
        // Order matters only between changes to the same log.
        if (tried.has(next.seq!) || blocked.has(next.logId)) continue;
        // Counted before sending, so Undo knows it may have arrived.
        const started = { ...next, attempts: next.attempts + 1, rejected: false };
        await outbox.put(started);
        return started;
      }
    });
    if (!entry) return;
    tried.add(entry.seq!);
    if (!(await send(entry))) return;
    if ((await outbox.get(entry.seq!)) !== undefined) blocked.add(entry.logId);
  }
}

let chain: Promise<unknown> = Promise.resolve();
/** One replay at a time, across tabs where the browser allows. */
export function flush(): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return navigator.locks.request("rhythm-sync", replay).then(() => {});
  }
  const run = chain.then(replay);
  chain = run.catch(() => {});
  return run;
}

/** Bumped on sign-out so a reply already on its way is not saved. */
let generation = 0;

export async function refreshSnapshot(): Promise<void> {
  const started = generation;
  const next = await api<OfflineSnapshot>("/api/offline");
  if (started === generation) await snapshot.put({ ...next, key: "current" });
}

export async function syncNow(): Promise<void> {
  await flush();
  await refreshSnapshot().catch(() => {});
}

export async function clearSnapshot(): Promise<void> {
  generation++;
  await snapshot.clear();
}

/** Sign-out: nothing stays on the device. */
export async function clearLocal(): Promise<void> {
  await clearSnapshot();
  await outbox.clear();
}

function useLive<T>(query: () => Promise<T>, initial: T): T {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    const subscription = liveQuery(query).subscribe({ next: setValue, error: () => {} });
    return () => subscription.unsubscribe();
  }, [query]);
  return value;
}

const NONE: OutboxEntry[] = [];
export const useOutbox = () => useLive(outboxEntries, NONE);

const readSnapshot = async () => (await snapshot.get("current")) ?? null;
/** `undefined` while loading, `null` when the device holds none. */
export const useSnapshot = () => useLive<OfflineSnapshot | null | undefined>(readSnapshot, undefined);
