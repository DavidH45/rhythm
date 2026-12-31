"use client";

import { ActivitiesSkeleton } from "@/components/skeletons";
import { newId } from "@/lib/id";
import { ArrowDown, ArrowUp, Pencil, Star } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Page } from "@/components/page";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { sendMutation, useResource, type Mutation } from "@/lib/client/api";
import type { CatalogDto, CategoryDto } from "@/lib/tracking/schemas";
import { SUGGESTIONS, type Suggestion, type SuggestionGroup } from "@/lib/tracking/suggestions";
import { cn } from "@/lib/utils";
import { Checkbox, Field } from "./fields";

const iconButton = "flex size-11 shrink-0 items-center justify-center rounded-xl disabled:opacity-30";

export function ManageView() {
  const { data, error, reload } = useResource<CatalogDto>("/api/catalog");
  const [editing, setEditing] = useState<CategoryDto | "new" | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // Open for a new owner, and stays as the owner leaves it while adding.
  const [suggestions, setSuggestions] = useState<boolean | null>(null);

  if (!data) {
    if (!error) return <ActivitiesSkeleton />;
    return (
      <Page title="Activities">
        <p role="alert">{error}</p>
      </Page>
    );
  }
  const categories = data.categories.filter((c) => !c.isArchived);
  const archivedCategories = data.categories.filter((c) => c.isArchived);
  const archived = data.activities.filter((a) => a.isArchived);

  async function run(...mutations: Mutation[]) {
    setBusy(true);
    setMessage("");
    try {
      for (const mutation of mutations) await sendMutation(mutation);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Not saved");
      return false;
    } finally {
      await reload();
      setBusy(false);
    }
  }

  function moveCategory(index: number, step: -1 | 1) {
    const ids = categories.map((c) => c.id);
    [ids[index], ids[index + step]] = [ids[index + step], ids[index]];
    void run({ type: "order", body: { kind: "categories", ids } });
  }

  function addSuggestion(group: SuggestionGroup, item: Suggestion) {
    const existing = categories.find((c) => c.name === group.name);
    const categoryId = existing?.id ?? newId();
    const create: Mutation = {
      type: "activity.create",
      body: {
        id: newId(),
        categoryId,
        color: group.color,
        isPrivate: group.isPrivate ?? false,
        isFavorite: true,
        trackingType: "EVENT",
        ...item,
      },
    };
    const { name, icon, color, isPrivate = false } = group;
    void run(
      ...(existing ? [] : [{ type: "category.create" as const, body: { id: categoryId, name, icon, color, isPrivate } }]),
      create,
    );
  }

  return (
    <Page title="Activities">
      <div className="grid grid-cols-2 gap-2">
        <Button asChild>
          <Link href="/activities/new">New activity</Link>
        </Button>
        <Button variant="secondary" onClick={() => setEditing("new")}>
          New category
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>

      {categories.map((category, index) => (
        <Card key={category.id} className="p-3">
          <div className="flex items-center gap-1">
            <h2 className="min-w-0 flex-1 truncate font-semibold">
              {category.icon} {category.name}
              {category.isPrivate && " 🔒"}
            </h2>
            <button
              type="button"
              aria-label={`Move ${category.name} up`}
              disabled={busy || index === 0}
              onClick={() => moveCategory(index, -1)}
              className={iconButton}
            >
              <ArrowUp aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              aria-label={`Move ${category.name} down`}
              disabled={busy || index === categories.length - 1}
              onClick={() => moveCategory(index, 1)}
              className={iconButton}
            >
              <ArrowDown aria-hidden className="size-5" />
            </button>
            <button type="button" aria-label={`Edit ${category.name}`} onClick={() => setEditing(category)} className={iconButton}>
              <Pencil aria-hidden className="size-5" />
            </button>
          </div>
          <ul>
            {data.activities
              .filter((a) => a.categoryId === category.id && !a.isArchived)
              .map((activity) => (
                <li key={activity.id} className="flex items-center gap-1">
                  <Link href={`/activities/${activity.id}/edit`} className="flex min-h-11 min-w-0 flex-1 items-center">
                    <span className="truncate">
                      {activity.icon} {activity.name}
                      {activity.isPrivate && " 🔒"}
                    </span>
                  </Link>
                  <button
                    type="button"
                    aria-label={`Favorite ${activity.name}`}
                    aria-pressed={activity.isFavorite}
                    disabled={busy}
                    onClick={() =>
                      void run({ type: "activity.update", id: activity.id, body: { isFavorite: !activity.isFavorite } })
                    }
                    className={iconButton}
                  >
                    <Star aria-hidden className={cn("size-5", activity.isFavorite && "fill-current text-ring")} />
                  </button>
                </li>
              ))}
          </ul>
        </Card>
      ))}

      {(archived.length > 0 || archivedCategories.length > 0) && (
        <details className="rounded-2xl bg-card p-4">
          <summary className="min-h-8 font-semibold">Archived</summary>
          {archivedCategories.map((category) => (
            <div key={category.id} className="flex items-center justify-between gap-2 py-1">
              <span>
                {category.icon} {category.name} (category)
              </span>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void run({ type: "category.update", id: category.id, body: { isArchived: false } })}
              >
                Restore
              </Button>
            </div>
          ))}
          {archived.map((activity) => (
            <div key={activity.id} className="flex items-center justify-between gap-2 py-1">
              <Link href={`/activities/${activity.id}`} className="flex min-h-11 items-center underline">
                {activity.icon} {activity.name}
              </Link>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void run({ type: "activity.update", id: activity.id, body: { isArchived: false } })}
              >
                Restore
              </Button>
            </div>
          ))}
        </details>
      )}

      <details
        className="rounded-2xl bg-card p-4"
        open={suggestions ?? data.activities.length === 0}
        onToggle={(event) => setSuggestions(event.currentTarget.open)}
      >
        <summary className="min-h-8 font-semibold">Starter suggestions</summary>
        {SUGGESTIONS.filter((group) => data.unlocked || !group.isPrivate).map((group) => (
          <div key={group.name} className="pt-3">
            <h3 className="pb-2 text-sm text-muted-foreground">
              {group.icon} {group.name}
              {group.isPrivate && " 🔒"}
            </h3>
            <div className="flex flex-wrap gap-2">
              {group.items
                .filter((item) => !data.activities.some((a) => a.name === item.name))
                .map((item) => (
                  <Button key={item.name} variant="secondary" disabled={busy} onClick={() => addSuggestion(group, item)}>
                    {item.icon} {item.name}
                  </Button>
                ))}
            </div>
          </div>
        ))}
      </details>

      {editing && (
        <Sheet title={editing === "new" ? "New category" : "Edit category"} onClose={() => setEditing(null)}>
          <CategoryForm
            category={editing === "new" ? undefined : editing}
            unlocked={data.unlocked}
            busy={busy}
            save={async (mutation) => {
              await run(mutation);
              setEditing(null); // any error shows on the page
            }}
          />
        </Sheet>
      )}
    </Page>
  );
}

function CategoryForm({
  category,
  unlocked,
  busy,
  save,
}: {
  category?: CategoryDto;
  unlocked: boolean;
  busy: boolean;
  save: (mutation: Mutation) => Promise<void>;
}) {
  const [id] = useState(() => category?.id ?? newId());
  const [name, setName] = useState(category?.name ?? "");
  const [icon, setIcon] = useState(category?.icon ?? "📁");
  const [color, setColor] = useState(category?.color ?? "#8b5cf6");
  const [isPrivate, setPrivate] = useState(category?.isPrivate ?? false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || !icon.trim()) return;
    const body = { name, icon, color, isPrivate };
    void save(category ? { type: "category.update", id, body } : { type: "category.create", body: { ...body, id } });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Name">
        <Input value={name} maxLength={60} required onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Emoji">
        <Input value={icon} maxLength={16} required onChange={(e) => setIcon(e.target.value)} />
      </Field>
      <Field label="Color">
        <Input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="p-1" />
      </Field>
      {unlocked && (
        <Checkbox
          label="Private: hide this category and its activities until unlocked"
          checked={isPrivate}
          onChange={(e) => setPrivate(e.target.checked)}
        />
      )}
      <Button type="submit" disabled={busy}>
        Save
      </Button>
      {category && (
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => void save({ type: "category.update", id, body: { isArchived: true } })}
        >
          Archive (history is kept)
        </Button>
      )}
    </form>
  );
}
