"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fromLocalInput } from "@/lib/time-zone";
import { valueError, type ActivityDto, type PrivateDetails } from "@/lib/tracking/schemas";
import type { LogExtras } from "./use-logger";

/** Optional overrides for one log: value, time, notes and private details. */
export function LogForm({
  activity,
  unlocked,
  timeZone,
  initialTime = "",
  onSubmit,
}: {
  activity: ActivityDto;
  unlocked: boolean;
  timeZone: string;
  /** A datetime-local value in the owner's zone, for entering past days. */
  initialTime?: string;
  onSubmit: (extras: LogExtras) => void;
}) {
  const type = activity.trackingType;
  const isDuration = type === "DURATION";
  const initial = activity.defaultValue === null ? "" : String(isDuration ? activity.defaultValue / 60 : activity.defaultValue);
  const [amount, setAmount] = useState(initial);
  const [time, setTime] = useState(initialTime);
  const [notes, setNotes] = useState("");
  const [details, setDetails] = useState<PrivateDetails>({});
  const [error, setError] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    const extras: LogExtras = {};
    if (type !== "EVENT") {
      const value = isDuration ? Math.round(Number(amount) * 60) : Number(amount);
      const problem = amount === "" ? "Enter a value" : valueError(type, value);
      if (problem) return setError(problem);
      if (isDuration) extras.durationSeconds = value;
      else extras.value = value;
    }
    if (time) {
      const at = fromLocalInput(time, timeZone);
      if (at.getTime() > Date.now() + 60_000) return setError("The time cannot be in the future");
      extras.occurredAt = at.toISOString();
    }
    if (notes.trim()) extras.notes = notes.trim();
    if (Object.values(details).some(Boolean)) extras.privateDetails = details;
    onSubmit(extras);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
      {type === "RATING" && (
        <fieldset>
          <legend className="pb-1 text-sm">Rating</legend>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 10 }, (_, i) => String(i + 1)).map((n) => (
              <Button
                key={n}
                type="button"
                variant={amount === n ? "default" : "secondary"}
                aria-pressed={amount === n}
                className="px-0"
                onClick={() => setAmount(n)}
              >
                {n}
              </Button>
            ))}
          </div>
        </fieldset>
      )}
      {(type === "COUNTER" || isDuration) && (
        <label className="flex flex-col gap-1 text-sm">
          {isDuration ? "Minutes" : `Amount${activity.unit ? ` (${activity.unit})` : ""}`}
          <Input type="number" inputMode="decimal" step="any" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
      )}
      <label className="flex flex-col gap-1 text-sm">
        Time (blank means now)
        <Input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Notes
        <Input value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {unlocked && (
        <details className="rounded-xl border border-border p-3">
          <summary className="min-h-8 text-sm">Private details 🔒</summary>
          {(["mood", "protection", "note"] as const).map((key) => (
            <label key={key} className="mt-2 flex flex-col gap-1 text-sm capitalize">
              {key}
              <Input
                value={details[key] ?? ""}
                maxLength={key === "note" ? 2000 : 100}
                onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))}
              />
            </label>
          ))}
        </details>
      )}
      <p role="alert" className="text-sm text-red-400">
        {error}
      </p>
      <Button type="submit">Log</Button>
    </form>
  );
}
