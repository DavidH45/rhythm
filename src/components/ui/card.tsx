import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div data-card className={cn("rounded-2xl border border-border/60 bg-card p-5 text-card-foreground", className)} {...props} />;
}
