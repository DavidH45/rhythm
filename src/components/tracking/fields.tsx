import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn("min-h-12 w-full rounded-xl border border-border bg-elevated px-4 text-base", className)} {...props} />;
}

export function Checkbox({ label, ...props }: { label: string } & ComponentProps<"input">) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" className="size-5 accent-[var(--primary)]" {...props} />
      {label}
    </label>
  );
}
