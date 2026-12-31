"use client";

import { Database } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { useState } from "react";
import { Field } from "@/components/tracking/fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError, useResource } from "@/lib/client/api";
import { ownerProof } from "@/lib/client/proof";
import { currentSubscription } from "@/lib/client/push";
import { clearLocal, outboxEntries } from "@/lib/client/sync";
import type { PrivacyDto } from "@/lib/tracking/schemas";

/** Confirm the owner again, then run one data action with the proof. */
async function withPasskey<T>(body: { action: "export" } | { action: "delete"; confirm: string }) {
  return api<T>("/api/data", "POST", { ...body, ...(await ownerProof("/api/data")) });
}

const reason = (error: unknown, fallback: string) => (error instanceof ApiError ? error.message : fallback);

/** iOS has no downloads in an installed app, so offer the share sheet first. */
async function save(file: File) {
  if (navigator.canShare?.({ files: [file] })) {
    // Closing the share sheet is not an error.
    return navigator.share({ files: [file] }).catch(() => {});
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DataSettings() {
  const { data } = useResource<PrivacyDto>("/api/private");
  const [file, setFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const locked = !data?.unlocked;

  async function prepare() {
    setBusy(true);
    setMessage("");
    setFile(null);
    try {
      const copy = await withPasskey<{ exportedAt: string }>({ action: "export" });
      const name = `rhythm-export-${copy.exportedAt.slice(0, 10)}.json`;
      // Held in memory only. Saving needs a second tap: sharing must follow one.
      setFile(new File([JSON.stringify(copy, null, 2)], name, { type: "application/json" }));
    } catch (error) {
      setMessage(reason(error, "Nothing was exported."));
    }
    setBusy(false);
  }

  async function erase() {
    setBusy(true);
    setMessage("");
    try {
      const unsent = (await outboxEntries().catch(() => [])).length;
      const extra = unsent ? ` ${unsent} unsynced changes on this device go too.` : "";
      if (!window.confirm(`Permanently delete all your Rhythm data?${extra}`)) return setBusy(false);
      await withPasskey({ action: "delete", confirm });
    } catch (error) {
      setMessage(reason(error, "Nothing was deleted."));
      return setBusy(false);
    }
    // The server has dropped this session: clean the device without further requests to it.
    await (await currentSubscription().catch(() => null))?.unsubscribe().catch(() => {});
    await clearLocal().catch(() => {});
    window.location.replace("/sign-in");
  }

  return (
    <Panel title="Your data" icon={Database}>
      <p className="text-sm text-muted-foreground">
        {locked ? "Unlock private content above to export or delete. " : ""}Each action asks you to confirm it is you.
      </p>
      <Button variant="secondary" disabled={locked || busy} onClick={() => void prepare()}>
        Export everything
      </Button>
      {file && !locked && (
        <>
          <p className="text-sm text-muted-foreground">
            The file includes private entries and notes in plain text. Keep it somewhere safe.
          </p>
          <Button onClick={() => void save(file)}>Save export file</Button>
        </>
      )}
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center text-sm">Delete all data</summary>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void erase();
          }}
        >
          <p className="text-sm text-muted-foreground">
            Removes every activity, entry, goal, reminder and setting, signs out all devices and revokes notifications and
            Shortcut tokens. Your sign-in method stays. There is no undo. Server backups keep old copies until they expire.
          </p>
          <Field label="Type DELETE to confirm">
            <Input
              value={confirm}
              autoCapitalize="characters"
              autoCorrect="off"
              autoComplete="off"
              spellCheck={false}
              disabled={locked}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </Field>
          <Button type="submit" variant="secondary" disabled={locked || busy || confirm !== "DELETE"}>
            Delete all data
          </Button>
        </form>
      </details>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}
