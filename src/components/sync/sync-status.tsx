"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CHANGED_EVENT } from "@/lib/client/api";
import { applyAnyway, discard, syncNow, useOutbox } from "@/lib/client/sync";
import type { OutboxEntry } from "@/lib/tracking/outbox";

const label = { create: "New entry", update: "Edit", delete: "Deletion", restore: "Undo" };

/**
 * Replays the outbox on launch, reconnect, foreground and request, and shows
 * what is waiting, what failed and when everything is synced.
 */
export function SyncStatus() {
  const entries = useOutbox();
  const [busy, setBusy] = useState(false);
  // A quick sync stays invisible, so a tap never shifts the screen under the next one.
  const [slow, setSlow] = useState(false);
  const [synced, setSynced] = useState(false);
  const queued = entries.length > 0;
  // Only a sync the owner saw waiting is worth confirming.
  if (!queued && slow) {
    setSlow(false);
    setSynced(true);
  }
  useEffect(() => {
    if (!synced) return;
    const timer = window.setTimeout(() => setSynced(false), 2500);
    return () => window.clearTimeout(timer);
  }, [synced]);
  useEffect(() => {
    if (!queued) return;
    const timer = window.setTimeout(() => setSlow(true), 1500);
    return () => window.clearTimeout(timer);
  }, [queued]);

  useEffect(() => {
    const run = () => document.visibilityState === "visible" && void syncNow();
    run();
    window.addEventListener("online", run);
    document.addEventListener("visibilitychange", run);
    // An activity may just have become private: replace the device copy now.
    window.addEventListener(CHANGED_EVENT, run);
    return () => {
      window.removeEventListener(CHANGED_EVENT, run);
      window.removeEventListener("online", run);
      document.removeEventListener("visibilitychange", run);
    };
  }, []);

  async function retry() {
    setBusy(true);
    await syncNow().finally(() => setBusy(false));
  }

  const problems = entries.filter((e) => e.status !== "pending");
  const waiting = entries.length - problems.length;
  const resolve = (action: Promise<void>) => void action.then(syncNow);
  const when = (entry: OutboxEntry) =>
    entry.op === "create" ? ` from ${new Date(entry.body.occurredAt!).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}` : "";

  return (
    <div aria-live="polite" className="mx-auto w-full max-w-lg px-4">
      {!slow && !problems.length ? (
        // Floats over the page, so nothing moves when it comes and goes.
        synced &&
        !queued && (
          <div className="page-fade pointer-events-none fixed inset-x-0 top-[calc(0.75rem+env(safe-area-inset-top))] z-30 flex justify-center">
            <p className="rounded-full border border-border bg-elevated px-4 py-2 text-sm shadow-lg">All changes synced ✓</p>
          </div>
        )
      ) : (
        <Card className="mt-3 flex flex-col gap-2 text-sm">
          <div className="flex items-center justify-between gap-3">
            <p>
              {[waiting && `${waiting} waiting to sync`, problems.length && `${problems.length} failed`]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <Button variant="secondary" disabled={busy} onClick={() => void retry()}>
              {busy ? "Syncing…" : "Retry"}
            </Button>
          </div>
          {problems.map((entry) => (
            <div key={entry.seq} className="flex flex-col gap-1 border-t border-border pt-2">
              <p>
                {label[entry.op]}
                {when(entry)}: {entry.error}
              </p>
              <div className="flex gap-2">
                {entry.op === "update" && entry.status === "conflict" && entry.currentVersion && (
                  <Button variant="secondary" onClick={() => resolve(applyAnyway(entry.seq!))}>
                    Apply my edit anyway
                  </Button>
                )}
                <Button
                  variant="ghost"
                  onClick={() => {
                    if (window.confirm("Discard this unsynced change?")) resolve(discard(entry.logId));
                  }}
                >
                  Discard
                </Button>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
