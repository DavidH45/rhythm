import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        // text-base (16px) stops iOS zooming on focus.
        "min-h-12 w-full rounded-xl border border-border bg-elevated px-4 text-base outline-none focus-visible:outline-2 focus-visible:outline-ring",
        className,
      )}
      {...props}
    />
  );
}
