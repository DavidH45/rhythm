"use client";

import { Zap } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { useState, type FormEvent } from "react";
import { Field, Select } from "@/components/tracking/fields";
import { Button } from "@/components/ui/button";
import { api, useResource } from "@/lib/client/api";
import type { CatalogDto, TokenDto } from "@/lib/tracking/schemas";

export function ShortcutSettings() {
  const catalog = useResource<CatalogDto>("/api/catalog");
  const tokens = useResource<TokenDto[]>("/api/shortcuts/tokens");
  const [activityId, setActivityId] = useState("");
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const all = catalog.data?.activities ?? [];
  const privateCategories = new Set(catalog.data?.categories.filter((c) => c.isPrivate).map((c) => c.id));
  const allowed = all.filter((a) => !a.isArchived && !a.isPrivate && !privateCategories.has(a.categoryId));
  const activity = allowed.find((a) => a.id === activityId);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That did not work");
    }
    await tokens.reload();
    setBusy(false);
  }

  function create(event: FormEvent) {
    event.preventDefault();
    if (!activity) return setMessage("Choose an activity");
    void run(async () => {
      const body = { activityId: activity.id, name: activity.name };
      setSecret((await api<{ token: string }>("/api/shortcuts/tokens", "POST", body)).token);
    });
  }

  return (
    <Panel title="Shortcuts and NFC" icon={Zap}>
      <p className="text-sm text-muted-foreground">
        A token can only add entries to one activity. Private activities are not allowed. Setup is described in
        docs/shortcuts.md.
      </p>
      {!catalog.data || !tokens.data ? (
        catalog.error || tokens.error ? <p role="alert">{catalog.error || tokens.error}</p> : <FieldSkeleton />
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {tokens.data.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3">
                <span className="text-sm">
                  {t.name}
                  <span className="block text-muted-foreground">
                    {t.lastUsedAt ? `Last used ${new Date(t.lastUsedAt).toLocaleDateString()}` : "Never used"}
                  </span>
                </span>
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => void run(() => api(`/api/shortcuts/tokens/${t.id}`, "DELETE"))}
                >
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
          <form className="flex flex-col gap-3" onSubmit={create}>
            <Field label="Activity">
              <Select value={activity ? activityId : ""} onChange={(e) => setActivityId(e.target.value)}>
                <option value="">Choose an activity</option>
                {allowed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.icon} {a.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Button type="submit" variant="secondary" disabled={busy}>
              Create token
            </Button>
          </form>
          {secret && (
            <div className="flex flex-col gap-2">
              <p className="text-sm">Copy this into the Shortcut now. It is not shown again.</p>
              <code className="select-all break-all rounded-xl bg-elevated p-3 text-sm">{secret}</code>
              <Button variant="ghost" onClick={() => setSecret("")}>
                Done
              </Button>
            </div>
          )}
        </>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}
