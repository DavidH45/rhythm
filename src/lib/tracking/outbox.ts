// Pure rules for showing unsent changes on top of server data. No browser APIs.
import { dayKey } from "@/lib/time-zone";
import type { PendingLog } from "./format";
import type { HomeActivity, LogCreate, LogDto, LogUpdate, OfflineSnapshot } from "./schemas";

export type OutboxEntry = {
  /** Replay order. */
  seq?: number;
  /** Stable across retries; the server applies it once. A create uses the log id. */
  mutationId: string;
  logId: string;
  activityId: string;
  status: "pending" | "failed" | "conflict";
  attempts: number;
  /** The server answered and refused, so it holds nothing from this entry. */
  rejected?: boolean;
  error?: string;
  /** For a conflict: the server's version, unless the entry was deleted. */
  currentVersion?: number;
} & (
  | { op: "create"; body: LogCreate }
  | { op: "update"; body: Omit<LogUpdate, "mutationId"> }
  | { op: "delete" }
  | { op: "restore"; deletionId: string }
);

export type SyncState = OutboxEntry["status"] | "synced";

/** True while the server cannot have applied this entry, so it may be changed or dropped. */
export const neverApplied = (entry: OutboxEntry) => entry.attempts === 0 || !!entry.rejected;

const newestFirst = (a: LogDto, b: LogDto) => b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id);

/**
 * Server rows with unsent changes applied, newest first. `fromCreate` builds a
 * row for a log the server has not sent, or returns null to leave it out.
 */
export function applyOutbox<T extends LogDto>(
  rows: T[],
  entries: OutboxEntry[],
  fromCreate: (log: LogDto) => T | null,
): (T & { sync: SyncState })[] {
  const byId = new Map(rows.map((row) => [row.id, { ...row, sync: "synced" as SyncState }]));
  for (const entry of entries) {
    let row = byId.get(entry.logId);
    if (entry.op === "create") {
      if (!row) {
        const { body } = entry;
        const made = fromCreate({
          id: body.id,
          activityId: body.activityId,
          occurredAt: body.occurredAt!,
          value: body.value ?? null,
          durationSeconds: body.durationSeconds ?? null,
          notes: body.notes ?? null,
          privateDetails: null,
          deleted: false,
          version: 1,
        });
        if (!made) continue;
        row = { ...made, sync: entry.status };
      }
    } else if (!row) continue;
    else if (entry.op === "update" && entry.status !== "conflict") {
      const { occurredAt, value, durationSeconds, notes } = entry.body;
      row = {
        ...row,
        ...(occurredAt !== undefined && { occurredAt }),
        ...(value !== undefined && { value }),
        ...(durationSeconds !== undefined && { durationSeconds }),
        ...(notes !== undefined && { notes: notes || null }),
      };
    } else if (entry.op === "delete") row = { ...row, deleted: true };
    else if (entry.op === "restore") row = { ...row, deleted: false };
    // The most serious state of any entry for this log wins.
    const rank = { synced: 0, pending: 1, failed: 2, conflict: 3 };
    byId.set(entry.logId, { ...row, sync: rank[entry.status] > rank[row.sync] ? entry.status : row.sync });
  }
  return [...byId.values()].filter((row) => !row.deleted).sort(newestFirst);
}

/** New logs still on the device, for adding to Home's server counts. */
export function pendingCreates(entries: OutboxEntry[]): PendingLog[] {
  const removed = new Set<string>();
  for (const e of entries) {
    if (e.op === "delete") removed.add(e.logId);
    if (e.op === "restore") removed.delete(e.logId);
  }
  return entries.flatMap((e) =>
    e.op === "create" && !removed.has(e.logId)
      ? [{ id: e.logId, activityId: e.activityId, occurredAt: e.body.occurredAt!, amount: e.body.durationSeconds ?? e.body.value ?? null }]
      : [],
  );
}

/** Home and recent history computed on the device from the last snapshot. */
export function offlineView(snapshot: OfflineSnapshot, entries: OutboxEntry[], now = new Date()) {
  const known = new Set(snapshot.activities.map((a) => a.id));
  const logs = applyOutbox(snapshot.logs, entries, (log) => (known.has(log.activityId) ? log : null));
  const today = dayKey(now, snapshot.timeZone);
  const inSnapshot = new Set(snapshot.logs.map((log) => Date.parse(log.occurredAt)));

  const activities = snapshot.activities.map((activity): HomeActivity => {
    const mine = logs.filter((log) => log.activityId === activity.id);
    const todays = mine.filter((log) => dayKey(log.occurredAt, snapshot.timeZone) === today);
    const summed = activity.trackingType === "COUNTER" || activity.trackingType === "DURATION";
    // The server's "last" covers older logs than the snapshot holds; ignore it if it points at one of those.
    const server = activity.lastOccurredAt;
    const older = server && !inSnapshot.has(Date.parse(server)) ? server : null;
    const last = [mine[0]?.occurredAt, older].filter(Boolean).sort().at(-1) ?? null;
    return {
      ...activity,
      todayCount: todays.length,
      todayTotal:
        summed && todays.length
          ? todays.reduce((sum, log) => sum + (log.durationSeconds ?? log.value ?? 0), 0)
          : null,
      lastOccurredAt: last,
    };
  });
  return { activities, logs, todayCount: activities.reduce((sum, a) => sum + a.todayCount, 0) };
}
