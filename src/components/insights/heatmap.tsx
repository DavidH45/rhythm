"use client";

import { useEffect, useRef, useState } from "react";
import { Card } from "@/components/ui/card";
import { formatDay } from "@/lib/insights/format";
import type { Charts } from "@/lib/insights/types";
import { addDays } from "@/lib/time-zone";

const SHADES = ["var(--elevated)", "#4c3a8a", "#6d4fcf", "#8b5cf6", "#c4b5fd"];
const CELL = "size-3 rounded-[3px]";
const entriesText = (n: number) => `${n} ${n === 1 ? "entry" : "entries"}`;

/** A year of days as a contribution graph: weeks as columns, Monday at the top. */
export function Heatmap({ heatmap, title }: { heatmap: Charts["heatmap"]; title?: string }) {
  const { from, to, days } = heatmap;
  const [selected, setSelected] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  // Today is at the right-hand end.
  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollLeft = element.scrollWidth;
  }, []);

  const weeks: string[][] = [];
  for (let start = from; start <= to; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((day) => day <= to));
  }
  const month = (week: string[]) => week[0].slice(0, 7);
  // Labelled where a month begins, unless the next begins too soon for both to fit.
  const labels = weeks.map((week, i) => {
    const starts = i === 0 || month(week) !== month(weeks[i - 1]);
    const crowded = [1, 2].some((step) => weeks[i + step] && month(weeks[i + step]) !== month(week));
    return starts && !crowded ? formatDay(week[0], { month: "short" }) : "";
  });
  const counts = Object.values(days);
  const max = Math.max(1, ...counts);
  const total = counts.reduce((sum, n) => sum + n, 0);
  const shade = (count: number) => SHADES[count ? Math.ceil((count / max) * 4) : 0];
  const summary = `${entriesText(total)} in the last year`;

  return (
    <Card className="flex flex-col gap-3">
      <div>
        {title && <h2 className="font-semibold">{title}</h2>}
        <p className={title ? "text-sm text-muted-foreground" : "font-semibold"}>{summary}</p>
      </div>
      <div className="flex gap-2 text-xs text-muted-foreground">
        <div aria-hidden className="grid grid-rows-[1rem_repeat(7,0.75rem)] gap-[3px] leading-3">
          {["", "Mon", "", "Wed", "", "Fri", "", ""].map((name, i) => (
            <span key={i}>{name}</span>
          ))}
        </div>
        <div ref={scroller} role="img" aria-label={`${summary}, on ${counts.length} days`} className="flex gap-[3px] overflow-x-auto pb-2 [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]">
          {weeks.map((week, i) => (
            <div key={week[0]} className="grid w-3 shrink-0 grid-rows-[1rem_repeat(7,0.75rem)] gap-[3px]">
              <span className="whitespace-nowrap leading-4">{labels[i]}</span>
              {week.map((day) => (
                <div
                  key={day}
                  data-day={day}
                  onClick={() => setSelected(day)}
                  className={`${CELL} ${day === selected ? "outline-2 outline-foreground" : ""}`}
                  style={{ background: shade(days[day] ?? 0) }}
                />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span role="status">
          {selected
            ? `${formatDay(selected, { day: "numeric", month: "short", year: "numeric" })}: ${entriesText(days[selected] ?? 0)}`
            : "Tap a day for details"}
        </span>
        <span aria-hidden className="flex items-center gap-1">
          Less
          {SHADES.map((color) => (
            <span key={color} className={CELL} style={{ background: color }} />
          ))}
          More
        </span>
      </div>
    </Card>
  );
}
