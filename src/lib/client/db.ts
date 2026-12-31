// What the device keeps. Never put private rows, private details or a pulled
// note in here: the snapshot comes from /api/offline, which omits them.
import Dexie, { type Table } from "dexie";
import type { OutboxEntry } from "@/lib/tracking/outbox";
import type { OfflineSnapshot } from "@/lib/tracking/schemas";

class RhythmDb extends Dexie {
  outbox!: Table<OutboxEntry, number>;
  snapshot!: Table<OfflineSnapshot & { key: "current" }, string>;

  constructor() {
    super("rhythm");
    this.version(1).stores({ outbox: "++seq, logId", snapshot: "key" });
  }
}

export const localDb = new RhythmDb();
