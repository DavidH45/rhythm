// The reminder worker: `npm run worker`. Logs counts and error names only.
import "dotenv/config";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { getDb } from "@/lib/db";
import { getVapid } from "@/lib/server/push";
import { runReminders } from "./run";

const INTERVAL_MS = 30_000;
/** Touched after each successful pass; the Compose health check reads its age. */
const HEARTBEAT = join(tmpdir(), "rhythm-worker-heartbeat");

if (!process.env.DATABASE_URL || !getVapid()) {
  console.error("Worker needs DATABASE_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT (mailto: or https:)");
  process.exit(1);
}

const stop = new AbortController();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => stop.abort());

console.log("Reminder worker started");
while (!stop.signal.aborted) {
  try {
    const { sent, failed, expired } = await runReminders();
    if (sent || failed || expired) console.log(`Reminders: ${sent} sent, ${failed} failed, ${expired} expired`);
    writeFileSync(HEARTBEAT, "");
  } catch (error) {
    console.error("Reminder run failed:", error instanceof Error ? error.name : "unknown");
  }
  // The next pass starts only after this one ends.
  await sleep(INTERVAL_MS, undefined, { signal: stop.signal }).catch(() => {});
}
await getDb().$disconnect();
