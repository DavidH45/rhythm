"use client";

import { HeatmapSkeleton, HomeSkeleton } from "@/components/skeletons";
import { ArrowDown, ArrowUp, Ellipsis, GripVertical, LayoutGrid, List, Lock, Plus, Sparkles } from "lucide-react";
import { motion, Reorder, useDragControls } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Heatmap } from "@/components/insights/heatmap";
import { EmptyState, Page } from "@/components/page";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { sendMutation, useResource } from "@/lib/client/api";
import { unlockPrivate } from "@/lib/client/private";
import { refreshSnapshot } from "@/lib/client/sync";
import type { InsightsDto } from "@/lib/insights/types";
import { formatAmount, formatLast, withPending } from "@/lib/tracking/format";
import type { HomeActivity, HomeDto } from "@/lib/tracking/schemas";
import { cn } from "@/lib/utils";
import { LogForm } from "./log-form";
import { needsValue, useLogger } from "./use-logger";

const LAYOUT_KEY = "rhythm.layout";
const layoutListeners = new Set<() => void>();

function useLayout() {
  const layout = useSyncExternalStore(
    (listener) => {
      layoutListeners.add(listener);
      return () => layoutListeners.delete(listener);
    },
    () => localStorage.getItem(LAYOUT_KEY) ?? "list",
    () => "list",
  );
  const set = (next: "list" | "grid") => {
    localStorage.setItem(LAYOUT_KEY, next);
    layoutListeners.forEach((listener) => listener());
  };
  return [layout, set] as const;
}

const iconButton = "flex size-12 shrink-0 items-center justify-center rounded-xl";

function summary(activity: HomeActivity, timeZone: string) {
  const parts = [];
  if (activity.todayCount) {
    const total = activity.todayTotal;
    parts.push(
      total === null
        ? `${activity.todayCount} today`
        : `${formatAmount(activity.trackingType, activity.unit, total)} today`,
    );
  }
  parts.push(formatLast(activity.lastOccurredAt, timeZone));
  return parts.join(" · ");
}

function ActivityTile({
  activity,
  timeZone,
  grid,
  onLog,
  onOptions,
}: {
  activity: HomeActivity;
  timeZone: string;
  grid: boolean;
  onLog: () => void;
  onOptions: () => void;
}) {
  const router = useRouter();
  const press = useRef<number | undefined>(undefined);
  /** Set after a long press or swipe so the click that follows does nothing. */
  const consumed = useRef(false);
  const cancel = () => window.clearTimeout(press.current);

  return (
    <motion.li
      drag="x"
      dragDirectionLock
      dragSnapToOrigin
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0.4, right: 0 }}
      onDragStart={() => {
        cancel();
        consumed.current = true;
      }}
      onDragEnd={(_, info) => {
        if (info.offset.x < -90) router.push(`/activities/${activity.id}/edit`);
      }}
      style={{ touchAction: "pan-y" }}
      className={cn(
        "flex select-none rounded-2xl border border-border/60 bg-card p-2 [-webkit-touch-callout:none]",
        grid ? "flex-col gap-1" : "items-center gap-2",
      )}
    >
      <Link
        href={`/activities/${activity.id}`}
        draggable={false}
        onPointerDown={() => {
          consumed.current = false;
          press.current = window.setTimeout(() => {
            consumed.current = true;
            onOptions();
          }, 500);
        }}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => consumed.current && event.preventDefault()}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-2"
      >
        <span aria-hidden className="text-2xl">
          {activity.icon}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-medium">{activity.name}</span>
          <span className={cn("block text-sm text-muted-foreground", !grid && "truncate")}>{summary(activity, timeZone)}</span>
        </span>
      </Link>
      <div className={cn("flex items-center", grid && "justify-between")}>
        <button type="button" aria-label={`Options for ${activity.name}`} onClick={onOptions} className={iconButton}>
          <Ellipsis aria-hidden className="size-5 text-muted-foreground" />
        </button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.88 }}
          aria-label={`Log ${activity.name}`}
          onClick={onLog}
          className={cn(iconButton, "bg-primary text-primary-foreground")}
        >
          <Plus aria-hidden />
        </motion.button>
      </div>
    </motion.li>
  );
}

function OrderRow({
  activity,
  onDrop,
  onMove,
}: {
  activity: HomeActivity;
  onDrop: () => void;
  onMove: (step: -1 | 1) => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={activity.id}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="flex items-center gap-2 rounded-2xl bg-card p-2"
    >
      <span
        aria-hidden
        onPointerDown={(event) => controls.start(event)}
        className={cn(iconButton, "cursor-grab touch-none")}
      >
        <GripVertical />
      </span>
      <span className="min-w-0 flex-1 truncate">
        {activity.icon} {activity.name}
      </span>
      <button type="button" aria-label={`Move ${activity.name} up`} onClick={() => onMove(-1)} className={iconButton}>
        <ArrowUp aria-hidden className="size-5" />
      </button>
      <button type="button" aria-label={`Move ${activity.name} down`} onClick={() => onMove(1)} className={iconButton}>
        <ArrowDown aria-hidden className="size-5" />
      </button>
    </Reorder.Item>
  );
}

export function HomeView() {
  const { data, error, reload, setData } = useResource<HomeDto>("/api/home");
  // Keeps the device copy of Home current for offline use.
  useEffect(() => void (data && refreshSnapshot().catch(() => {})), [data]);
  // Same totals as Insights, so private entries follow the same rules.
  const insights = useResource<InsightsDto>("/api/insights");
  const { pending, log, toast } = useLogger((saved) => {
    if (saved) setData((current) => current && withPending(current, [saved]));
    void reload();
    void insights.reload();
  });
  const [layout, setLayout] = useLayout();
  const [options, setOptions] = useState<HomeActivity | null>(null);
  const [adding, setAdding] = useState(false);
  const [order, setOrder] = useState<string[] | null>(null);
  const orderRef = useRef<string[]>([]);
  const [message, setMessage] = useState("");

  if (!data) {
    if (!error) return <HomeSkeleton />;
    return (
      <Page title="Home">
        <Card className="flex flex-col gap-3">
          <p role="alert">{error}</p>
          <Button onClick={() => void reload()}>Try again</Button>
        </Card>
      </Page>
    );
  }

  const home = withPending(data, pending);
  const favorites = home.activities.filter((a) => a.isFavorite);
  const others = home.activities.filter((a) => !a.isFavorite);
  const current = options && home.activities.find((a) => a.id === options.id);
  const quickLog = (activity: HomeActivity) => (needsValue(activity) ? setOptions(activity) : log(activity));

  const changeOrder = (ids: string[]) => {
    orderRef.current = ids;
    setOrder(ids);
  };
  async function saveOrder(ids = orderRef.current) {
    try {
      await sendMutation({ type: "order", body: { kind: "activities", ids } });
      setMessage("Order saved");
      await reload();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Order not saved");
      await reload();
      changeOrder([]);
      setOrder(null);
    }
  }
  function move(id: string, step: -1 | 1) {
    const ids = [...orderRef.current];
    const from = ids.indexOf(id);
    const to = from + step;
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    changeOrder(ids);
    void saveOrder(ids);
  }

  const byId = new Map(home.activities.map((a) => [a.id, a]));

  return (
    <Page title="Home">
      <div className="-mt-2 flex items-center justify-between gap-2">
        <p className="text-muted-foreground">
          {home.todayCount === 1 ? "1 activity" : `${home.todayCount} activities`} logged today
        </p>
        {home.activities.length > 0 && !order && (
          <button
            type="button"
            aria-label={layout === "grid" ? "Show as list" : "Show as grid"}
            onClick={() => setLayout(layout === "grid" ? "list" : "grid")}
            className={iconButton}
          >
            {layout === "grid" ? <List aria-hidden /> : <LayoutGrid aria-hidden />}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
      )}

      {home.activities.length === 0 ? (
        <>
          <EmptyState icon={Sparkles} title="Nothing to log yet" hint="Create an activity or pick a suggestion." />
          <Button asChild>
            <Link href="/activities">Add activities</Link>
          </Button>
        </>
      ) : order ? (
        <Reorder.Group axis="y" values={order} onReorder={changeOrder} className="flex flex-col gap-2">
          {order.map((id) => {
            const activity = byId.get(id);
            return (
              activity && (
                <OrderRow key={id} activity={activity} onDrop={() => void saveOrder()} onMove={(step) => move(id, step)} />
              )
            );
          })}
        </Reorder.Group>
      ) : (
        <>
          {favorites.length === 0 && (
            <p className="text-muted-foreground">No favorites yet. Use the add button to log anything else.</p>
          )}
          <ul className={cn("gap-2", layout === "grid" ? "grid grid-cols-2" : "flex flex-col")}>
            {favorites.map((activity) => (
              <ActivityTile
                key={activity.id}
                activity={activity}
                timeZone={home.timeZone}
                grid={layout === "grid"}
                onLog={() => quickLog(activity)}
                onOptions={() => setOptions(activity)}
              />
            ))}
          </ul>
        </>
      )}

      {home.showLockedNotice && (
        <Button
          variant="ghost"
          onClick={() => void unlockPrivate().catch(() => setMessage(navigator.onLine ? "Private content stayed locked." : "Unlocking needs a connection."))}
        >
          <Lock aria-hidden className="size-4" /> Private activities are locked. Unlock
        </Button>
      )}

      {home.activities.length > 0 &&
        !order &&
        (insights.data ? (
          <Heatmap title="All activity" heatmap={insights.data.charts.heatmap} />
        ) : (
          !insights.error && <HeatmapSkeleton />
        ))}

      {home.activities.length > 0 && (
        <div className="flex justify-center gap-2 pb-20">
          {home.activities.length > 1 && (
            <Button
              variant="secondary"
              onClick={() => {
                setMessage("");
                if (order) setOrder(null);
                else changeOrder(home.activities.map((a) => a.id));
              }}
            >
              {order ? "Done" : "Reorder"}
            </Button>
          )}
          <Button variant="secondary" asChild>
            <Link href="/activities">Manage</Link>
          </Button>
        </div>
      )}
      <p role="status" className="text-center text-sm text-muted-foreground">
        {message}
      </p>

      {!order && home.activities.length > 0 && (
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          aria-label="Log another activity"
          onClick={() => setAdding(true)}
          className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
        >
          <Plus aria-hidden className="size-7" />
        </motion.button>
      )}
      {toast}

      {adding && (
        <Sheet title="Log another activity" onClose={() => setAdding(false)}>
          {others.length === 0 && <p className="text-muted-foreground">Everything is already on Home.</p>}
          {others.map((activity) => (
            <Button
              key={activity.id}
              variant="secondary"
              className="justify-between"
              onClick={() => {
                setAdding(false);
                quickLog(activity);
              }}
            >
              <span>
                {activity.icon} {activity.name}
              </span>
              <span className="text-sm text-muted-foreground">{formatLast(activity.lastOccurredAt, home.timeZone)}</span>
            </Button>
          ))}
          <Button asChild>
            <Link href="/activities/new">New activity</Link>
          </Button>
        </Sheet>
      )}

      {current && (
        <Sheet title={`${current.icon} ${current.name}`} onClose={() => setOptions(null)}>
          <LogForm
            activity={current}
            unlocked={home.unlocked}
            timeZone={home.timeZone}
            onSubmit={(extras) => {
              setOptions(null);
              log(current, extras);
            }}
          />
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" asChild>
              <Link href={`/activities/${current.id}`}>History</Link>
            </Button>
            <Button variant="secondary" asChild>
              <Link href={`/activities/${current.id}/edit`}>Edit</Link>
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setOptions(null);
                void sendMutation({ type: "activity.update", id: current.id, body: { isFavorite: !current.isFavorite } })
                  .catch((e: Error) => setMessage(e.message))
                  .then(reload);
              }}
            >
              {current.isFavorite ? "Unpin" : "Favorite"}
            </Button>
          </div>
        </Sheet>
      )}
    </Page>
  );
}
