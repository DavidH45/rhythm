"use client";

import { Target } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { useState, type FormEvent } from "react";
import { Checkbox, Field, Select } from "@/components/tracking/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sendMutation, useResource } from "@/lib/client/api";
import {
  goalError,
  MAX_INTERVAL_DAYS,
  type CatalogDto,
  type GoalDto,
  type GoalPeriod,
  type GoalSave,
  type TrackingType,
} from "@/lib/tracking/schemas";

const PERIOD_LABELS: Record<GoalPeriod, string> = {
  DAILY: "Each day",
  WEEKLY: "Each week (Monday to Sunday)",
  MONTHLY: "Each calendar month",
  INTERVAL: "At least once every N days",
};

/** Durations are entered in minutes and stored in seconds. */
const scale = (type: TrackingType) => (type === "DURATION" ? 60 : 1);

export function GoalSettings() {
  const catalog = useResource<CatalogDto>("/api/catalog");
  const goals = useResource<GoalDto[]>("/api/goals");
  const [selected, setSelected] = useState("");

  const activities = catalog.data?.activities.filter((a) => !a.isArchived) ?? [];
  const activity = activities.find((a) => a.id === selected);
  const goal = goals.data?.find((g) => g.activityId === selected);

  return (
    <Panel title="Goals" icon={Target}>
      {!catalog.data || !goals.data ? (
        catalog.error || goals.error ? <p role="alert">{catalog.error || goals.error}</p> : <FieldSkeleton />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">Activities without a goal are only tracked.</p>
          <Field label="Activity">
            <Select value={activity ? selected : ""} onChange={(e) => setSelected(e.target.value)}>
              <option value="">Choose an activity</option>
              {activities.map((a) => {
                const has = goals.data!.some((g) => g.activityId === a.id);
                return (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                    {has ? " · has a goal" : ""}
                  </option>
                );
              })}
            </Select>
          </Field>
          {activity && (
            <GoalForm
              key={activity.id}
              activityId={activity.id}
              type={activity.trackingType}
              unit={activity.unit}
              goal={goal}
              onSaved={() => void goals.reload()}
            />
          )}
        </>
      )}
    </Panel>
  );
}

function GoalForm({
  activityId,
  type,
  unit,
  goal,
  onSaved,
}: {
  activityId: string;
  type: TrackingType;
  unit: string | null;
  goal?: GoalDto;
  onSaved: () => void;
}) {
  const [period, setPeriod] = useState<GoalPeriod>(goal?.period ?? "DAILY");
  const [target, setTarget] = useState(goal && goal.period !== "INTERVAL" ? String(goal.target / scale(type)) : "1");
  const [days, setDays] = useState(String(goal?.intervalDays ?? 7));
  const [enabled, setEnabled] = useState(goal?.enabled ?? true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const targetLabel =
    type === "DURATION" ? "Target (minutes)" : type === "COUNTER" ? `Target amount${unit ? ` (${unit})` : ""}` : "Target (times)";

  async function run(work: () => Promise<unknown>, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      setMessage(done);
      onSaved();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Not saved");
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const body: GoalSave =
      period === "INTERVAL"
        ? { period, enabled, intervalDays: Number(days) }
        : { period, enabled, target: Number(target) * scale(type) };
    const problem =
      period === "INTERVAL" && !(Number.isInteger(body.intervalDays) && body.intervalDays! >= 1 && body.intervalDays! <= MAX_INTERVAL_DAYS)
        ? `Enter 1 to ${MAX_INTERVAL_DAYS} days`
        : goalError(type, body);
    if (problem) return setMessage(problem);
    void run(() => sendMutation({ type: "goal.save", id: activityId, body }), "Saved");
  }

  return (
    <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
      <Field label="How often">
        <Select value={period} onChange={(e) => setPeriod(e.target.value as GoalPeriod)}>
          {Object.entries(PERIOD_LABELS).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {period === "INTERVAL" ? (
        <Field label="Days">
          <Input type="number" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
      ) : (
        <Field label={targetLabel}>
          <Input type="number" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
      )}
      <Checkbox label="Show this goal" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
      <Button type="submit" disabled={busy}>
        Save goal
      </Button>
      {goal && (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => void run(() => sendMutation({ type: "goal.delete", id: activityId }), "Removed")}
        >
          Remove goal
        </Button>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </form>
  );
}
