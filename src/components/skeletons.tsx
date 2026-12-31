// Placeholders laid out like the screens they stand in for, so nothing jumps
// when the content arrives. Keep them in step with those screens.
import type { ReactNode } from "react";
import { Loading, Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const WIDTHS = ["w-24", "w-32", "w-20", "w-28"];
const card = "rounded-2xl border border-border/60 bg-card";

/** A whole screen, with a bar where the title will be. */
function Screen({ children }: { children: ReactNode }) {
  return (
    <Loading className="mx-auto w-full max-w-lg gap-4 px-4 pt-6">
      <Skeleton className="h-9 w-36" />
      {children}
    </Loading>
  );
}

function Box({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn(card, "flex flex-col gap-3 p-5", className)}>{children}</div>;
}

/** A labelled value, as in statistics lists. */
function Rows({ count }: { count: number }) {
  return (
    <div className="divide-y divide-border">
      {times(count).map((i) => (
        <div key={i} className="flex justify-between py-3">
          <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
          <Skeleton className="h-4 w-14" />
        </div>
      ))}
    </div>
  );
}

export function HeatmapSkeleton() {
  return (
    <Box>
      <Skeleton className="h-5 w-24" />
      <Skeleton className="h-4 w-44" />
      <div className="flex gap-[3px] overflow-hidden pl-8 pt-[19px] pb-2">
        {times(19).map((week) => (
          <div key={week} className="flex flex-col gap-[3px]">
            {times(7).map((day) => (
              <Skeleton key={day} className="size-3 rounded-[3px]" />
            ))}
          </div>
        ))}
      </div>
      <Skeleton className="h-3 w-full" />
    </Box>
  );
}

export function HomeSkeleton() {
  return (
    <Screen>
      <div className="-mt-2 flex items-center justify-between">
        <Skeleton className="h-4 w-44" />
        <Skeleton className="m-3 size-6 rounded-md" />
      </div>
      <div className="flex flex-col gap-2">
        {times(3).map((i) => (
          <div key={i} className={cn(card, "flex items-center gap-2 p-2")}>
            <div className="flex min-h-14 flex-1 items-center gap-3 px-2">
              <Skeleton className="size-7 rounded-full" />
              <div className="flex flex-col gap-2">
                <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
                <Skeleton className="h-3 w-16" />
              </div>
            </div>
            <Skeleton className="mx-3.5 h-1.5 w-5" />
            <Skeleton className="size-12" />
          </div>
        ))}
      </div>
      <HeatmapSkeleton />
      <div className="flex justify-center gap-2">
        <Skeleton className="h-12 w-24" />
        <Skeleton className="h-12 w-24" />
      </div>
    </Screen>
  );
}

/** Day cards of history entries. */
export function EntriesSkeleton() {
  return (
    <Loading className="gap-4">
      {[3, 2].map((count, day) => (
        <Box key={day} className="gap-1">
          <Skeleton className="h-5 w-24" />
          <div className="divide-y divide-border">
            {times(count).map((i) => (
              <div key={i} className="flex flex-col gap-2 py-3">
                <div className="flex justify-between">
                  <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
                  <Skeleton className="h-4 w-12" />
                </div>
                <Skeleton className="h-3 w-16" />
              </div>
            ))}
          </div>
        </Box>
      ))}
    </Loading>
  );
}

export function HistorySkeleton() {
  return (
    <Screen>
      <Skeleton className="h-[3.25rem] rounded-2xl" />
      <Skeleton className="h-12" />
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <Skeleton className="h-12" />
      <EntriesSkeleton />
    </Screen>
  );
}

export function InsightsSkeleton() {
  return (
    <Screen>
      <div className="flex flex-col gap-1">
        <Skeleton className="h-4 w-12" />
        <Skeleton className="h-12" />
      </div>
      <Box>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-3/4" />
      </Box>
      <Box>
        <Skeleton className="h-5 w-24" />
        <Rows count={4} />
      </Box>
      <HeatmapSkeleton />
    </Screen>
  );
}

export function SettingsSkeleton() {
  const closed = (i: number) => (
    <div key={i} className={cn(card, "flex min-h-16 items-center gap-3 px-5")}>
      <Skeleton className="size-5 rounded-md" />
      <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
    </div>
  );
  return (
    <Screen>
      <Box>
        <div className="flex items-center gap-3">
          <Skeleton className="size-5 rounded-md" />
          <Skeleton className="h-4 w-20" />
        </div>
        <Skeleton className="h-12" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </Box>
      {[5, 2].map((count) => (
        <div key={count} className="flex flex-col gap-2">
          <Skeleton className="mx-1 h-4 w-20" />
          {times(count).map(closed)}
        </div>
      ))}
    </Screen>
  );
}

export function ActivitiesSkeleton() {
  return (
    <Screen>
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <div className="h-5" />
      <Box className="gap-0 p-3">
        <Skeleton className="my-3 h-5 w-24" />
        {times(4).map((i) => (
          <div key={i} className="flex min-h-11 items-center justify-between">
            <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
            <Skeleton className="m-3 size-5 rounded-full" />
          </div>
        ))}
      </Box>
    </Screen>
  );
}

/** An activity's graph and statistics. */
export function StatsSkeleton() {
  return (
    <Loading className="gap-4">
      <HeatmapSkeleton />
      <Box>
        <Skeleton className="h-5 w-24" />
        <Rows count={6} />
      </Box>
    </Loading>
  );
}

export function ActivitySkeleton() {
  return (
    <Screen>
      <div className="grid grid-cols-3 gap-2">
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
      <StatsSkeleton />
    </Screen>
  );
}

export function FormSkeleton() {
  return (
    <Screen>
      <Box>
        {times(4).map((i) => (
          <div key={i} className="flex flex-col gap-1">
            <Skeleton className={cn("h-4", WIDTHS[i % 4])} />
            <Skeleton className="h-12" />
          </div>
        ))}
        <Skeleton className="h-12" />
      </Box>
    </Screen>
  );
}
