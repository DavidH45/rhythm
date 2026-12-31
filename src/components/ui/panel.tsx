"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";

/** A collapsible settings section. Contents stay mounted while closed. */
export function Panel({
  title,
  icon: Icon,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon: LucideIcon;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details
      data-card
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-2xl border border-border/60 bg-card"
    >
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 rounded-2xl px-5 focus-visible:outline-2 focus-visible:outline-ring [&::-webkit-details-marker]:hidden">
        <Icon aria-hidden className="size-5 shrink-0 text-ring" />
        <h2 className="flex-1 font-semibold">{title}</h2>
        <ChevronDown aria-hidden className="size-5 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className="flex flex-col gap-3 px-5 pb-5">{children}</div>
    </details>
  );
}
