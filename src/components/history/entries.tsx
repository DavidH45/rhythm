"use client";

// Day-grouped entries and the edit sheet, shared by History and the offline screen.
import { newId } from "@/lib/id";
import { useState, type FormEvent } from "react";
import { Sheet } from "@/components/sheet";
import { Field, Select } from "@/components/tracking/fields";
import type { Toast } from "@/components/tracking/use-toast";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ApiError, sendMutation } from "@/lib/client/api";
import { queueUpdate, removeLog, syncNow, type Changes } from "@/lib/client/sync";
import { dayKey, fromLocalInput, toLocalInput } from "@/lib/time-zone";
import { formatAmount } from "@/lib/tracking/format";
import type { SyncState } from "@/lib/tracking/outbox";
import { valueError, type HistoryItem, type PrivateDetails } from "@/lib/tracking/schemas";

export type Entry = HistoryItem & { sync: SyncState };

const badge: Record<SyncState, string> = { synced: "", pending: "Pending", failed: "Failed", conflict: "Conflict" };

/** A day key has no zone of its own, so it is formatted as UTC. */
export const dayLabel = (key: string) =>
  new Date(`${key}T00:00:00Z`).toLocaleDateString([], {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export function EntryList({
  entries,
  timeZone,
  onSelect,
}: {
  entries: Entry[];
  timeZone: string;
  onSelect: (entry: Entry) => void;
}) {
  const days = new Map<string, Entry[]>();
  for (const entry of entries) {
    const key = dayKey(entry.occurredAt, timeZone);
    days.set(key, [...(days.get(key) ?? []), entry]);
  }
  return [...days].map(([key, list]) => (
    <Card key={key} data-day={key}>
      <h2 className="pb-1 font-semibold">{dayLabel(key)}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {list.map((entry) => {
          const amount = entry.durationSeconds ?? entry.value;
          return (
            <li key={entry.id}>
              <button type="button" onClick={() => onSelect(entry)} className="min-h-12 w-full py-2 text-left">
                <span className="flex justify-between gap-3">
                  <span className="min-w-0 truncate">
                    {entry.icon} {entry.activityName}
                  </span>
                  <span className="shrink-0 text-muted-foreground">
                    {new Date(entry.occurredAt).toLocaleTimeString([], { timeZone, hour: "numeric", minute: "2-digit" })}
                  </span>
                </span>
                <span className="block text-sm break-words text-muted-foreground">
                  {[
                    amount === null ? "" : formatAmount(entry.trackingType, entry.unit, amount),
                    entry.notes,
                    entry.privateDetails && `🔒 ${Object.values(entry.privateDetails).join(" · ")}`,
                    badge[entry.sync],
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  ));
}

export function EntrySheet({
  entry,
  timeZone,
  unlocked,
  notesHidden = false,
  show,
  onClose,
  onChanged,
}: {
  entry: Entry;
  timeZone: string;
  unlocked: boolean;
  /** The device holds no notes for synced entries, so they cannot be edited offline. */
  notesHidden?: boolean;
  show: (toast: Toast | null, ms?: number) => void;
  onClose: () => void;
  onChanged: () => void;
}) {
  const type = entry.trackingType;
  const isDuration = type === "DURATION";
  const stored = entry.durationSeconds ?? entry.value;
  const initialAmount = stored === null ? "" : String(isDuration ? stored / 60 : stored);
  const initialTime = toLocalInput(entry.occurredAt, timeZone);
  const [time, setTime] = useState(initialTime);
  const [amount, setAmount] = useState(initialAmount);
  const [notes, setNotes] = useState(entry.notes ?? "");
  const [details, setDetails] = useState<PrivateDetails>(entry.privateDetails ?? {});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const offlineMessage = (e: unknown) =>
    e instanceof ApiError && e.status === 0 ? "Private entries need a connection." : (e as Error).message;

  function done(message: string) {
    show({ text: message }, 2500);
    onChanged();
    onClose();
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const changes: Changes = {};
    // Only real edits are sent, so an untouched repeated hour is never shifted.
    if (time !== initialTime) {
      if (!time) return setError("Enter a time");
      const at = fromLocalInput(time, timeZone);
      if (at.getTime() > Date.now() + 60_000) return setError("The time cannot be in the future");
      changes.occurredAt = at.toISOString();
    }
    if (type !== "EVENT" && amount !== initialAmount) {
      const value = isDuration ? Math.round(Number(amount) * 60) : Number(amount);
      const problem = amount === "" ? "Enter a value" : valueError(type, value);
      if (problem) return setError(problem);
      if (isDuration) changes.durationSeconds = value;
      else changes.value = value;
    }
    if (!notesHidden && notes.trim() !== (entry.notes ?? "")) changes.notes = notes.trim();
    const changedDetails = (["mood", "protection", "note"] as const).some(
      (key) => (details[key] ?? "") !== (entry.privateDetails?.[key] ?? ""),
    );
    if (!Object.keys(changes).length && !changedDetails) return onClose();

    setBusy(true);
    try {
      if (entry.ordinary && !changedDetails) {
        await queueUpdate(entry, changes);
        void syncNow();
      } else {
        await sendMutation({
          type: "log.update",
          id: entry.id,
          body: {
            ...changes,
            ...(changedDetails && { privateDetails: details }),
            mutationId: newId(),
            baseVersion: entry.version,
          },
        });
      }
      done("Entry saved");
    } catch (e) {
      setBusy(false);
      setError(offlineMessage(e));
      onChanged();
    }
  }

  async function remove() {
    setBusy(true);
    try {
      let undo: () => Promise<unknown>;
      if (entry.ordinary) {
        const restore = await removeLog(entry);
        void syncNow();
        undo = () => restore().then(() => void syncNow());
      } else {
        const deletionId = newId();
        await sendMutation({ type: "log.delete", id: entry.id, mutationId: deletionId });
        const body = { mutationId: newId(), deletionId };
        undo = () => sendMutation({ type: "log.restore", id: entry.id, body });
      }
      const runUndo = () =>
        void undo().then(
          () => {
            show({ text: "Entry restored" }, 2500);
            onChanged();
          },
          (e) => show({ text: `Undo failed. ${offlineMessage(e)}`, action: { label: "Retry", run: runUndo } }, 10_000),
        );
      show({ text: `${entry.activityName} deleted`, action: { label: "Undo", run: runUndo } });
      onChanged();
      onClose();
    } catch (e) {
      setBusy(false);
      setError(offlineMessage(e));
    }
  }

  return (
    <Sheet title={`${entry.icon} ${entry.activityName}`} onClose={onClose}>
      <form onSubmit={(e) => void save(e)} className="flex flex-col gap-3" noValidate>
        <Field label="Time">
          <Input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
        {type === "RATING" && (
          <Field label="Rating">
            <Select value={amount} onChange={(e) => setAmount(e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i + 1}>{i + 1}</option>
              ))}
            </Select>
          </Field>
        )}
        {(type === "COUNTER" || isDuration) && (
          <Field label={isDuration ? "Minutes" : `Amount${entry.unit ? ` (${entry.unit})` : ""}`}>
            <Input type="number" inputMode="decimal" step="any" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
        )}
        {notesHidden ? (
          <p className="text-sm text-muted-foreground">Notes of synced entries need a connection.</p>
        ) : (
          <Field label="Notes">
            <Input value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        )}
        {unlocked &&
          (["mood", "protection", "note"] as const).map((key) => (
            <Field key={key} label={`🔒 Private ${key}`}>
              <Input
                value={details[key] ?? ""}
                maxLength={key === "note" ? 2000 : 100}
                onChange={(e) => setDetails((d) => ({ ...d, [key]: e.target.value }))}
              />
            </Field>
          ))}
        <p role="alert" className="text-sm text-red-400">
          {error}
        </p>
        <Button type="submit" disabled={busy}>
          Save
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => void remove()}>
          Delete entry
        </Button>
      </form>
    </Sheet>
  );
}
