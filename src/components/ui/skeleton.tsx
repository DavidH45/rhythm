import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-xl bg-elevated", className)} />;
}

/** Announces the wait once. Fades in late, so quick loads never flash. */
export function Loading({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div role="status" className={cn("late-fade flex flex-col gap-3", className)}>
      <span className="sr-only">Loading…</span>
      {children}
    </div>
  );
}

/** The inside of a settings panel or form. */
export function FieldSkeleton() {
  return (
    <Loading>
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-12 w-full" />
    </Loading>
  );
}
