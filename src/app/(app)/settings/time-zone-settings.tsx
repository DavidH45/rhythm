"use client";

import { Globe } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function TimeZoneSettings({ initial }: { initial: string }) {
  const [zone, setZone] = useState(initial);
  const [status, setStatus] = useState("");

  async function save(timeZone: string) {
    setZone(timeZone);
    setStatus("Saving…");
    const response = await fetch("/api/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timeZone }),
    }).catch(() => null);
    setStatus(response?.ok ? "Saved" : "Not saved. Check the zone name and your connection.");
  }

  return (
    <Panel title="Time zone" icon={Globe}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void save(zone.trim());
        }}
      >
        <p className="text-sm text-muted-foreground">Decides where each day starts, e.g. Europe/London.</p>
        <Input aria-label="Time zone" value={zone} onChange={(e) => setZone(e.target.value)} autoCapitalize="off" autoCorrect="off" />
        <Button type="submit">Save</Button>
        <Button type="button" variant="secondary" onClick={() => void save(Intl.DateTimeFormat().resolvedOptions().timeZone)}>
          Use this device’s zone
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {status}
        </p>
      </form>
    </Panel>
  );
}
