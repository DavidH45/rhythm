"use client";

import { FormSkeleton } from "@/components/skeletons";
import { newId } from "@/lib/id";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Page } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sendMutation, useResource } from "@/lib/client/api";
import { TRACKING_TYPES, valueError, type CatalogDto, type TrackingType } from "@/lib/tracking/schemas";
import { Checkbox, Field, Select } from "./fields";

const NEW = "new";
const TYPE_LABELS: Record<TrackingType, string> = {
  EVENT: "Event (just happened)",
  COUNTER: "Counter (amount)",
  DURATION: "Duration (time spent)",
  RATING: "Rating (1–10)",
};

export function ActivityForm({ id }: { id?: string }) {
  const { data, error } = useResource<CatalogDto>("/api/catalog");
  const title = id ? "Edit activity" : "New activity";
  const activity = id ? data?.activities.find((a) => a.id === id) : undefined;
  if (!data || (id && !activity)) {
    if (!data && !error) return <FormSkeleton />;
    return (
      <Page title={title}>
        <p role="alert">{error || "Not found"}</p>
      </Page>
    );
  }
  return (
    <Page title={title}>
      <Fields key={activity?.id ?? NEW} catalog={data} id={id} />
    </Page>
  );
}

function Fields({ catalog, id }: { catalog: CatalogDto; id?: string }) {
  const router = useRouter();
  const [activity] = useState(() => catalog.activities.find((a) => a.id === id));
  const categories = catalog.categories.filter((c) => !c.isArchived || c.id === activity?.categoryId);
  // Fixed ids: submitting twice creates one of each.
  const [ids] = useState(() => ({ activity: newId(), category: newId() }));
  const [form, setForm] = useState(() => ({
    name: activity?.name ?? "",
    icon: activity?.icon ?? "⭐",
    color: activity?.color ?? "#8b5cf6",
    categoryId: activity?.categoryId ?? categories[0]?.id ?? NEW,
    categoryName: categories.length ? "" : "General",
    trackingType: activity?.trackingType ?? ("EVENT" as TrackingType),
    unit: activity?.unit ?? "",
    defaultValue:
      activity?.defaultValue == null
        ? ""
        : String(activity.trackingType === "DURATION" ? activity.defaultValue / 60 : activity.defaultValue),
    isPrivate: activity?.isPrivate ?? false,
    isFavorite: activity?.isFavorite ?? true,
  }));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  const type = form.trackingType;

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
      router.push("/activities");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Not saved");
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form.name.trim() || !form.icon.trim()) return setMessage("Enter a name and an emoji");
    let defaultValue: number | null = null;
    if (type !== "EVENT" && form.defaultValue !== "") {
      defaultValue = type === "DURATION" ? Math.round(Number(form.defaultValue) * 60) : Number(form.defaultValue);
      const problem = valueError(type, defaultValue);
      if (problem) return setMessage(problem);
    }
    void run(async () => {
      let categoryId = form.categoryId;
      if (categoryId === NEW) {
        categoryId = ids.category;
        await sendMutation({
          type: "category.create",
          body: { id: categoryId, name: form.categoryName.trim() || "General", icon: "📁", color: form.color },
        });
      }
      const body = {
        categoryId,
        name: form.name,
        icon: form.icon,
        color: form.color,
        trackingType: type,
        unit: type === "COUNTER" ? form.unit.trim() || null : null,
        defaultValue,
        isPrivate: form.isPrivate,
        isFavorite: form.isFavorite,
      };
      await sendMutation(
        activity
          ? { type: "activity.update", id: activity.id, body }
          : { type: "activity.create", body: { ...body, id: ids.activity } },
      );
    });
  }

  return (
    <Card>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <Field label="Name">
          <Input value={form.name} maxLength={60} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Emoji">
            <Input value={form.icon} maxLength={16} onChange={(e) => set("icon", e.target.value)} />
          </Field>
          <Field label="Color">
            <Input type="color" value={form.color} onChange={(e) => set("color", e.target.value)} className="p-1" />
          </Field>
        </div>
        <Field label="Category">
          <Select value={form.categoryId} onChange={(e) => set("categoryId", e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
                {c.isPrivate ? " 🔒" : ""}
              </option>
            ))}
            <option value={NEW}>New category…</option>
          </Select>
        </Field>
        {form.categoryId === NEW && (
          <Field label="New category name">
            <Input value={form.categoryName} maxLength={60} onChange={(e) => set("categoryName", e.target.value)} />
          </Field>
        )}
        <Field label="Type">
          <Select
            value={type}
            onChange={(e) =>
              setForm((f) => ({
                ...f,
                trackingType: e.target.value as TrackingType,
                defaultValue: e.target.value === "COUNTER" ? "1" : e.target.value === "DURATION" ? "30" : "",
              }))
            }
          >
            {TRACKING_TYPES.map((t) => (
              <option key={t} value={t}>
                {TYPE_LABELS[t]}
              </option>
            ))}
          </Select>
        </Field>
        {type === "COUNTER" && (
          <Field label="Unit (optional)">
            <Input value={form.unit} maxLength={20} onChange={(e) => set("unit", e.target.value)} />
          </Field>
        )}
        {type !== "EVENT" && (
          <Field label={type === "DURATION" ? "One-tap minutes" : "One-tap value (blank asks each time)"}>
            <Input
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              value={form.defaultValue}
              onChange={(e) => set("defaultValue", e.target.value)}
            />
          </Field>
        )}
        <Checkbox label="Favorite (show on Home)" checked={form.isFavorite} onChange={(e) => set("isFavorite", e.target.checked)} />
        {catalog.unlocked ? (
          <Checkbox label="Private 🔒" checked={form.isPrivate} onChange={(e) => set("isPrivate", e.target.checked)} />
        ) : (
          <p className="text-sm text-muted-foreground">Unlock in Settings to create private activities.</p>
        )}
        <p role="alert" className="text-sm text-red-400">
          {message}
        </p>
        <Button type="submit" disabled={busy}>
          Save
        </Button>
        {activity && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() =>
              void run(() =>
                sendMutation({ type: "activity.update", id: activity.id, body: { isArchived: !activity.isArchived } }),
              )
            }
          >
            {activity.isArchived ? "Restore" : "Archive (history is kept)"}
          </Button>
        )}
      </form>
    </Card>
  );
}
