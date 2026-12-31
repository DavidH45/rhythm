"use client";

import { Lock } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, Select } from "@/components/tracking/fields";
import { sendMutation, useResource } from "@/lib/client/api";
import { lockPrivate, unlockPrivate } from "@/lib/client/private";
import type { PrivacyDto, PrivacyUpdate } from "@/lib/tracking/schemas";

export function PrivacySettings() {
  const { data, error, reload } = useResource<PrivacyDto>("/api/private");
  const [message, setMessage] = useState("");
  if (!data) {
    return (
      <Panel title="Privacy" icon={Lock} defaultOpen>
        {error ? <p role="alert">{error}</p> : <FieldSkeleton />}
      </Panel>
    );
  }

  async function save(body: PrivacyUpdate) {
    setMessage("");
    try {
      await sendMutation({ type: "privacy.update", body });
      setMessage("Saved");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Not saved");
    }
    await reload();
  }
  const locked = !data.unlocked;

  return (
    <Panel title="Privacy" icon={Lock} defaultOpen>
      {locked ? (
        <Button onClick={() => void unlockPrivate().catch(() => setMessage("Private content stayed locked."))}>
          Unlock private content
        </Button>
      ) : (
        <Button onClick={() => void lockPrivate().catch(() => setMessage("Could not lock. Check your connection."))}>
          Lock now
        </Button>
      )}
      <p className="text-sm text-muted-foreground">
        Unlocking asks you to confirm it is you and ends after 15 minutes at most. {locked && "Unlock to change these settings."}
      </p>
      <Checkbox
        label="Discreet Mode: show no sign of private content while locked"
        checked={data.discreetMode}
        disabled={locked && data.discreetMode}
        onChange={(e) => void save({ discreetMode: e.target.checked })}
      />
      <Checkbox
        label="Leave private entries out of general statistics"
        checked={data.excludePrivateFromStats}
        disabled={locked}
        onChange={(e) => void save({ excludePrivateFromStats: e.target.checked })}
      />
      <Field label="Lock after inactivity">
        <Select
          value={data.inactivityLockMinutes ?? ""}
          disabled={locked}
          onChange={(e) =>
            void save({ inactivityLockMinutes: e.target.value ? (Number(e.target.value) as 1 | 2 | 5) : null })
          }
        >
          <option value="">Off</option>
          <option value="1">1 minute</option>
          <option value="2">2 minutes</option>
          <option value="5">5 minutes</option>
        </Select>
      </Field>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}
