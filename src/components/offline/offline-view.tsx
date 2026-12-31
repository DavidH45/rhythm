"use client";

// The offline screen. It is a public page with no server data: everything shown
// comes from this device, which never holds private content.
import { Ellipsis, Plus, WifiOff } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { EntryList, EntrySheet, type Entry } from "@/components/history/entries";
import { Page } from "@/components/page";
import { Sheet } from "@/components/sheet";
import { SyncStatus } from "@/components/sync/sync-status";
import { LogForm } from "@/components/tracking/log-form";
import { needsValue, useLogger } from "@/components/tracking/use-logger";
import { useToast } from "@/components/tracking/use-toast";
import { Card } from "@/components/ui/card";
import { useOutbox, useSnapshot } from "@/lib/client/sync";
import { formatAmount, formatLast } from "@/lib/tracking/format";
import { offlineView } from "@/lib/tracking/outbox";
import type { HomeActivity } from "@/lib/tracking/schemas";

function subscribe(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

/** A full load: the service worker answers with the real app if the server is reachable. */
function OpenApp({ label }: { label: string }) {
  return (
    // eslint-disable-next-line @next/next/no-html-link-for-pages
    <a href="/" className="inline-flex min-h-12 items-center justify-center rounded-xl bg-elevated px-6">
      {label}
    </a>
  );
}

export function OfflineView() {
  const snapshot = useSnapshot();
  const queued = useOutbox();
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => false);
  const logger = useLogger(() => {});
  const { show, toast } = useToast();
  const [options, setOptions] = useState<HomeActivity | null>(null);
  const [selected, setSelected] = useState<Entry | null>(null);
  // "Today" moves on while the screen stays open.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (!snapshot) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <WifiOff aria-hidden className="size-10 text-muted-foreground" />
        <h1 className="text-xl font-semibold">You’re offline</h1>
        <p className="text-muted-foreground">
          {queued.length ? `${queued.length} changes are saved here. ` : ""}Reconnect to open Rhythm.
        </p>
        <OpenApp label="Try again" />
      </main>
    );
  }

  const view = offlineView(snapshot, queued, now);
  const byId = new Map(view.activities.map((a) => [a.id, a]));
  const entries: Entry[] = view.logs.map((log) => {
    const { name, icon, trackingType, unit, categoryId } = byId.get(log.activityId)!;
    return { ...log, activityName: name, icon, trackingType, unit, categoryId, ordinary: true };
  });
  const sorted = [...view.activities].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite));

  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[calc(2rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)]">
      <SyncStatus />
      <Page title="Offline">
        <p className="text-sm text-muted-foreground">
          Log and edit ordinary activities here; changes sync later. Private activities, notes, search and the calendar
          need a connection.
        </p>
        {online && <OpenApp label="Back online? Open Rhythm" />}
        <p>{view.todayCount === 1 ? "1 activity" : `${view.todayCount} activities`} logged today</p>
        <ul className="flex flex-col gap-2">
          {sorted.map((activity) => (
            <li
              key={activity.id}
              className="flex items-center gap-2 rounded-2xl border border-border/60 bg-card p-2"
            >
              <span className="min-w-0 flex-1 px-2">
                <span className="block truncate font-medium">
                  {activity.icon} {activity.name}
                </span>
                <span className="block truncate text-sm text-muted-foreground">
                  {[
                    activity.todayCount &&
                      (activity.todayTotal === null
                        ? `${activity.todayCount} today`
                        : `${formatAmount(activity.trackingType, activity.unit, activity.todayTotal)} today`),
                    formatLast(activity.lastOccurredAt, snapshot.timeZone, now),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <button
                type="button"
                aria-label={`Options for ${activity.name}`}
                onClick={() => setOptions(activity)}
                className="flex size-12 shrink-0 items-center justify-center rounded-xl"
              >
                <Ellipsis aria-hidden className="size-5 text-muted-foreground" />
              </button>
              <button
                type="button"
                aria-label={`Log ${activity.name}`}
                onClick={() => (needsValue(activity) ? setOptions(activity) : logger.log(activity))}
                className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"
              >
                <Plus aria-hidden />
              </button>
            </li>
          ))}
        </ul>
        <h2 className="text-lg font-semibold">Last 30 days</h2>
        {entries.length === 0 && (
          <Card>
            <p className="text-muted-foreground">No entries.</p>
          </Card>
        )}
        <EntryList entries={entries} timeZone={snapshot.timeZone} onSelect={setSelected} />
      </Page>
      {toast}
      {logger.toast}
      {options && (
        <Sheet title={`${options.icon} ${options.name}`} onClose={() => setOptions(null)}>
          <LogForm
            activity={options}
            unlocked={false}
            timeZone={snapshot.timeZone}
            onSubmit={(extras) => {
              setOptions(null);
              logger.log(options, extras);
            }}
          />
        </Sheet>
      )}
      {selected && (
        <EntrySheet
          entry={selected}
          timeZone={snapshot.timeZone}
          unlocked={false}
          // Notes are on the device only for entries it has not sent yet.
          notesHidden={!queued.some((e) => e.op === "create" && e.logId === selected.id)}
          show={show}
          onClose={() => setSelected(null)}
          onChanged={() => {}}
        />
      )}
    </div>
  );
}
