"use client";

import { EntriesSkeleton } from "@/components/skeletons";
import { Segmented } from "@/components/ui/segmented";
import { ChevronLeft, ChevronRight, Lock } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Page } from "@/components/page";
import { Sheet } from "@/components/sheet";
import { Field, Select } from "@/components/tracking/fields";
import { LogForm } from "@/components/tracking/log-form";
import { useLogger, type Loggable } from "@/components/tracking/use-logger";
import { useToast, type Toast } from "@/components/tracking/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, useResource } from "@/lib/client/api";
import { unlockPrivate } from "@/lib/client/private";
import { onSynced, useOutbox } from "@/lib/client/sync";
import { addDays, dayKey } from "@/lib/time-zone";
import { applyOutbox } from "@/lib/tracking/outbox";
import type { CalendarDto, CatalogDto, HistoryDto, HistoryItem } from "@/lib/tracking/schemas";
import { dayLabel, EntryList, EntrySheet, type Entry } from "./entries";

type Filters = { q: string; categoryId: string; activityId: string };

const queryString = (values: Record<string, string>) =>
  new URLSearchParams(Object.entries(values).filter(([, v]) => v)).toString();

/** Keeps the loaded pages together and refetches them all after a change. */
function useHistory(query: string) {
  const [data, setData] = useState<(HistoryDto & { query: string }) | null>(null);
  const [error, setError] = useState("");
  const [want, setWant] = useState({ query, count: 50 });
  const count = want.query === query ? want.count : 50;
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++latest.current;
    try {
      let page = await api<HistoryDto>(`/api/history?${query}`);
      let items = page.items;
      while (page.nextCursor && items.length < count) {
        page = await api<HistoryDto>(`/api/history?${queryString({ cursor: page.nextCursor })}&${query}`);
        items = [...items, ...page.items];
      }
      if (request !== latest.current) return;
      setData({ ...page, items, query });
      setError("");
    } catch (e) {
      if (request !== latest.current) return;
      setError((e as Error).message);
    }
  }, [query, count]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading on mount
    void reload();
    const onVisible = () => document.visibilityState === "visible" && void reload();
    document.addEventListener("visibilitychange", onVisible);
    const unsubscribe = onSynced(() => void reload());
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      unsubscribe();
    };
  }, [reload]);

  return {
    data: data?.query === query ? data : null,
    error,
    reload,
    more: () => setWant({ query, count: (data?.items.length ?? 0) + 1 }),
  };
}

function Timeline({
  filters,
  day,
  catalog,
  revision,
  show,
}: {
  filters: Filters;
  day: string;
  catalog: CatalogDto | null;
  /** Bumped by changes made outside this list. */
  revision: number;
  show: (toast: Toast | null, ms?: number) => void;
}) {
  const { data, error, reload, more } = useHistory(queryString({ ...filters, day }));
  const queued = useOutbox();
  const [selected, setSelected] = useState<Entry | null>(null);
  useEffect(() => {
    if (revision) void reload();
  }, [revision, reload]);

  if (!data) {
    if (!error) return <EntriesSkeleton />;
    return (
      <Card className="flex flex-col gap-3">
        <p role="alert">{error}</p>
        <Button onClick={() => void reload()}>Try again</Button>
      </Card>
    );
  }

  // Unsent new logs appear too, unless a text search is on (names and notes are searched by the server).
  const entries = applyOutbox<HistoryItem>(data.items, queued, (log) => {
    const activity = catalog?.activities.find((a) => a.id === log.activityId);
    const matches =
      activity &&
      !filters.q &&
      (!day || dayKey(log.occurredAt, data.timeZone) === day) &&
      (!filters.activityId || filters.activityId === activity.id) &&
      (!filters.categoryId || filters.categoryId === activity.categoryId);
    if (!matches) return null;
    const { name, icon, trackingType, unit, categoryId } = activity;
    return { ...log, activityName: name, icon, trackingType, unit, categoryId, ordinary: true };
    // An edit can move an entry off the chosen day.
  }).filter((entry) => !day || dayKey(entry.occurredAt, data.timeZone) === day);

  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      {entries.length === 0 && <p className="text-muted-foreground">No entries.</p>}
      <EntryList entries={entries} timeZone={data.timeZone} onSelect={setSelected} />
      {data.nextCursor && (
        <Button variant="secondary" onClick={more}>
          Load older
        </Button>
      )}
      {selected && (
        <EntrySheet
          entry={selected}
          timeZone={data.timeZone}
          unlocked={data.unlocked}
          show={show}
          onClose={() => setSelected(null)}
          onChanged={() => void reload()}
        />
      )}
    </>
  );
}

function Calendar({
  filters,
  day,
  onDay,
  revision,
}: {
  filters: Filters;
  day: string;
  onDay: (day: string) => void;
  revision: number;
}) {
  const [month, setMonth] = useState(() => (day || dayKey(new Date(), Intl.DateTimeFormat().resolvedOptions().timeZone)).slice(0, 7));
  const { data, error, reload } = useResource<CalendarDto>(`/api/history/calendar?${queryString({ ...filters, month })}`);
  useEffect(() => onSynced(() => void reload()), [reload]);
  useEffect(() => {
    if (revision) void reload();
  }, [revision, reload]);

  const first = `${month}-01`;
  const lead = new Date(`${first}T00:00:00Z`).getUTCDay();
  const length = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate();
  const shift = (days: number) => {
    setMonth(addDays(first, days).slice(0, 7));
    onDay("");
  };
  const arrow = "flex size-11 items-center justify-center rounded-xl";

  return (
    <Card>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={arrow} onClick={() => shift(-1)}>
          <ChevronLeft aria-hidden />
        </button>
        <h2 className="font-semibold">
          {new Date(`${first}T00:00:00Z`).toLocaleDateString([], { timeZone: "UTC", month: "long", year: "numeric" })}
        </h2>
        <button type="button" aria-label="Next month" className={arrow} onClick={() => shift(31)}>
          <ChevronRight aria-hidden />
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {["S", "M", "T", "W", "T", "F", "S"].map((name, i) => (
          <span key={i} aria-hidden className="text-muted-foreground">
            {name}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length }, (_, i) => {
          const key = addDays(first, i);
          const count = data?.days[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              data-date={key}
              data-count={count}
              aria-label={`${dayLabel(key)}: ${count} entries`}
              aria-pressed={key === day}
              onClick={() => onDay(key === day ? "" : key)}
              className={`flex min-h-12 flex-col items-center justify-center rounded-xl ${
                key === day ? "bg-primary text-primary-foreground" : key === data?.today ? "bg-elevated" : ""
              }`}
            >
              {i + 1}
              <span aria-hidden className="h-4 text-xs font-semibold">
                {count || ""}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function HistoryView({ activityId, categoryId }: { activityId: string; categoryId: string }) {
  const [view, setView] = useState<"timeline" | "calendar">("timeline");
  const [filters, setFilters] = useState<Filters>({ q: "", categoryId, activityId });
  const [search, setSearch] = useState("");
  const [day, setDay] = useState("");
  const [revision, setRevision] = useState(0);
  const [adding, setAdding] = useState(false);
  const [adds, setAdds] = useState("");
  const { data: catalog } = useResource<CatalogDto>("/api/catalog");
  const { data: settings } = useResource<{ timeZone: string }>("/api/settings");
  const { show, toast } = useToast();
  const changed = () => setRevision((n) => n + 1);
  const logger = useLogger(changed);

  useEffect(() => {
    const timer = window.setTimeout(() => setFilters((f) => ({ ...f, q: search.trim() })), 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const categories = catalog?.categories ?? [];
  const activities = (catalog?.activities ?? []).filter(
    (a) => !filters.categoryId || a.categoryId === filters.categoryId,
  );
  const choices = (catalog?.activities ?? []).filter((a) => !a.isArchived);
  const chosen = choices.find((a) => a.id === adds);
  const loggable: Loggable | undefined = chosen && {
    ...chosen,
    ordinary: !chosen.isPrivate && !categories.find((c) => c.id === chosen.categoryId)?.isPrivate,
  };
  const zone = settings?.timeZone;
  const pastDay = day && zone && day < dayKey(new Date(), zone) ? `${day}T12:00` : "";

  return (
    <Page title="History">
      <Segmented
        value={view}
        options={[
          ["timeline", "Timeline"],
          ["calendar", "Calendar"],
        ]}
        onChange={(next) => {
          setView(next);
          setDay("");
        }}
      />
      <Input type="search" aria-label="Search history" placeholder="Search notes and names" value={search} onChange={(e) => setSearch(e.target.value)} />
      <div className="grid grid-cols-2 gap-2">
        <Select
          aria-label="Category"
          value={filters.categoryId}
          onChange={(e) => setFilters((f) => ({ ...f, categoryId: e.target.value, activityId: "" }))}
        >
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Activity"
          value={filters.activityId}
          onChange={(e) => setFilters((f) => ({ ...f, activityId: e.target.value }))}
        >
          <option value="">All activities</option>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>
              {a.icon} {a.name}
            </option>
          ))}
        </Select>
      </div>
      <Button variant="secondary" disabled={!choices.length || !zone} onClick={() => setAdding(true)}>
        Add entry{day && ` on ${dayLabel(day)}`}
      </Button>
      {catalog && !catalog.unlocked && (
        <p className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
          Private entries need an online unlock.
          <Button variant="ghost" onClick={() => void unlockPrivate().catch(() => show({ text: "Stayed locked." }))}>
            <Lock aria-hidden className="size-4" /> Unlock
          </Button>
        </p>
      )}

      {view === "calendar" && <Calendar filters={filters} day={day} onDay={setDay} revision={revision} />}
      {(view === "timeline" || day) && (
        <Timeline filters={filters} day={day} catalog={catalog} revision={revision} show={show} />
      )}
      {toast}
      {logger.toast}

      {adding && zone && (
        <Sheet title="Add entry" onClose={() => setAdding(false)}>
          <Field label="Activity">
            <Select value={adds} onChange={(e) => setAdds(e.target.value)}>
              <option value="">Choose…</option>
              {choices.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.icon} {a.name}
                </option>
              ))}
            </Select>
          </Field>
          {loggable && (
            <LogForm
              key={loggable.id}
              activity={loggable}
              unlocked={!!catalog?.unlocked}
              timeZone={zone}
              initialTime={pastDay}
              onSubmit={(extras) => {
                setAdding(false);
                logger.log(loggable, extras);
              }}
            />
          )}
        </Sheet>
      )}
    </Page>
  );
}
