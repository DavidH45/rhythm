"use client";

import { AlarmClock } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { newId } from "@/lib/id";
import { useState, type FormEvent } from "react";
import { Checkbox, Field, Select } from "@/components/tracking/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendMutation, useResource } from "@/lib/client/api";
import {
  reminderError,
  type ActivityDto,
  type CatalogDto,
  type ReminderDto,
  type ReminderKind,
  type ReminderSave,
} from "@/lib/tracking/schemas";

const KIND_LABELS: Record<ReminderKind, string> = {
  SCHEDULED: "Once, on a date",
  RECURRING: "Repeating, on chosen days",
  ELAPSED: "Days since the last log",
  MISSING: "Not logged by a time",
  WEEKLY_TARGET: "Weekly target not yet met",
};
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];

function summary(r: ReminderDto, activity?: ActivityDto) {
  const days = r.weekdays?.length === 7 ? "daily" : r.weekdays?.map((d) => DAYS[d - 1]).join(", ");
  const target = activity?.trackingType === "DURATION" ? `${r.target! / 60} min` : String(r.target);
  const rule = {
    SCHEDULED: `once on ${r.date}`,
    RECURRING: `${days}`,
    ELAPSED: `${r.intervalDays} days after the last log`,
    MISSING: `if not logged, ${days}`,
    WEEKLY_TARGET: `if under ${target} this week, ${days}`,
  }[r.kind];
  return `${rule} at ${r.time}${r.enabled ? "" : " · paused"}`;
}

export function ReminderSettings() {
  const catalog = useResource<CatalogDto>("/api/catalog");
  const reminders = useResource<ReminderDto[]>("/api/reminders");
  /** The open form: an existing reminder's id, or a new one. */
  const [editing, setEditing] = useState<{ id: string; reminder?: ReminderDto } | null>(null);
  const [message, setMessage] = useState("");

  const activities = catalog.data?.activities ?? [];
  const byId = new Map(activities.map((a) => [a.id, a]));

  async function run(work: () => Promise<unknown>, done: string) {
    setMessage("");
    try {
      await work();
      setMessage(done);
      setEditing(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Not saved");
    }
    await reminders.reload();
  }

  return (
    <Panel title="Reminders" icon={AlarmClock}>
      {!catalog.data || !reminders.data ? (
        catalog.error || reminders.error ? <p role="alert">{catalog.error || reminders.error}</p> : <FieldSkeleton />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {reminders.data.map((r) => {
              const activity = byId.get(r.activityId);
              const { id, ...body } = r;
              return (
                <li key={id} className="flex flex-col gap-1">
                  <span className="text-sm">
                    {activity ? `${activity.icon} ${activity.name}` : "Activity"}
                    <span className="block text-muted-foreground">{summary(r, activity)}</span>
                  </span>
                  <span className="flex flex-wrap gap-2">
                    <Button variant="secondary" onClick={() => setEditing({ id, reminder: r })}>
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() =>
                        void run(
                          () => sendMutation({ type: "reminder.save", id, body: { ...body, enabled: !r.enabled } }),
                          r.enabled ? "Paused" : "Resumed",
                        )
                      }
                    >
                      {r.enabled ? "Pause" : "Resume"}
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => void run(() => sendMutation({ type: "reminder.delete", id }), "Removed")}
                    >
                      Remove
                    </Button>
                  </span>
                </li>
              );
            })}
          </ul>
          {editing ? (
            <ReminderForm
              key={editing.id}
              activities={activities.filter((a) => !a.isArchived)}
              reminder={editing.reminder}
              onCancel={() => setEditing(null)}
              onSave={(body) => run(() => sendMutation({ type: "reminder.save", id: editing.id, body }), "Saved")}
            />
          ) : (
            <Button variant="secondary" onClick={() => setEditing({ id: newId() })}>
              Add reminder
            </Button>
          )}
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}

function ReminderForm({
  activities,
  reminder,
  onSave,
  onCancel,
}: {
  activities: ActivityDto[];
  reminder?: ReminderDto;
  onSave: (body: ReminderSave) => Promise<void>;
  onCancel: () => void;
}) {
  const [activityId, setActivityId] = useState(reminder?.activityId ?? "");
  const [kind, setKind] = useState<ReminderKind>(reminder?.kind ?? "RECURRING");
  const [time, setTime] = useState(reminder?.time ?? "20:00");
  const [date, setDate] = useState(reminder?.date ?? "");
  const [weekdays, setWeekdays] = useState(reminder?.weekdays ?? EVERY_DAY);
  const [interval, setInterval] = useState(String(reminder?.intervalDays ?? 14));
  const activity = activities.find((a) => a.id === activityId);
  // Durations are entered in minutes and stored in seconds.
  const scale = activity?.trackingType === "DURATION" ? 60 : 1;
  const [target, setTarget] = useState(reminder?.target ? String(reminder.target / scale) : "3");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!activity) return setProblem("Choose an activity");
    const body: ReminderSave = {
      activityId,
      kind,
      time,
      enabled: reminder?.enabled ?? true,
      ...(kind === "SCHEDULED" && { date: date || undefined }),
      ...(kind === "ELAPSED" && { intervalDays: Number(interval) }),
      ...(kind !== "SCHEDULED" && kind !== "ELAPSED" && { weekdays }),
      ...(kind === "WEEKLY_TARGET" && { target: Number(target) * scale }),
    };
    const error = reminderError(activity.trackingType, body);
    if (error) return setProblem(error);
    setProblem("");
    setBusy(true);
    await onSave(body);
    setBusy(false);
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      <Field label="Activity">
        <Select value={activity ? activityId : ""} onChange={(e) => setActivityId(e.target.value)}>
          <option value="">Choose an activity</option>
          {activities.map((a) => (
            <option key={a.id} value={a.id}>
              {a.icon} {a.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Remind me">
        <Select value={kind} onChange={(e) => setKind(e.target.value as ReminderKind)}>
          {Object.entries(KIND_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {kind === "SCHEDULED" && (
        <Field label="Date">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      )}
      {kind === "ELAPSED" && (
        <Field label="Days after the last log">
          <Input type="number" inputMode="numeric" value={interval} onChange={(e) => setInterval(e.target.value)} />
        </Field>
      )}
      {kind === "WEEKLY_TARGET" && (
        <Field label={scale === 60 ? "Weekly target (minutes)" : "Weekly target (times or amount)"}>
          <Input type="number" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
      )}
      {kind !== "SCHEDULED" && kind !== "ELAPSED" && (
        <fieldset className="flex flex-wrap gap-x-4">
          <legend className="text-sm">Days</legend>
          {DAYS.map((label, i) => (
            <Checkbox
              key={label}
              label={label}
              checked={weekdays.includes(i + 1)}
              onChange={(e) => setWeekdays(e.target.checked ? [...weekdays, i + 1].sort() : weekdays.filter((d) => d !== i + 1))}
            />
          ))}
        </fieldset>
      )}
      <Field label="Time">
        <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
      </Field>
      <Button type="submit" disabled={busy}>
        Save reminder
      </Button>
      <Button type="button" variant="ghost" onClick={onCancel}>
        Cancel
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {problem}
      </p>
    </form>
  );
}
