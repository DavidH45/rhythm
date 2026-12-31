"use client";

import { Bell } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { FieldSkeleton } from "@/components/ui/skeleton";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, useResource } from "@/lib/client/api";
import { disablePush, enablePush, pushSupported, refreshPush } from "@/lib/client/push";
import type { PushDto } from "@/lib/tracking/schemas";

export function NotificationSettings() {
  const push = useResource<PushDto>("/api/push");
  const [device, setDevice] = useState<"checking" | "unsupported" | "on" | "off">("checking");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const { reload } = push;

  useEffect(() => {
    const check = pushSupported() ? refreshPush().then((on) => (on ? "on" : "off") as "on" | "off") : Promise.resolve("unsupported" as const);
    void check
      .catch(() => "off" as const)
      .then((state) => {
        setDevice(state);
        void reload();
      });
  }, [reload]);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      setMessage(await work());
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "That did not work");
    }
    await reload();
    setBusy(false);
  }

  const publicKey = push.data?.publicKey;

  return (
    <Panel title="Notifications" icon={Bell}>
      <p className="text-sm text-muted-foreground">
        Reminders only ever say “You have a routine reminder.” On iPhone, add Rhythm to the Home Screen and open it from
        there.
      </p>
      {!push.data ? (
        push.error ? <p role="alert">{push.error}</p> : <FieldSkeleton />
      ) : !publicKey ? (
        <p className="text-sm">Push is not set up on the server (VAPID keys are missing).</p>
      ) : device === "unsupported" ? (
        <p className="text-sm">This browser cannot receive notifications.</p>
      ) : device === "on" ? (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await disablePush();
              setDevice("off");
              return "Turned off on this device";
            })
          }
        >
          Turn off on this device
        </Button>
      ) : (
        <Button
          disabled={busy || device === "checking"}
          onClick={() =>
            void run(async () => {
              await enablePush(publicKey);
              setDevice("on");
              return "Turned on";
            })
          }
        >
          Turn on for this device
        </Button>
      )}
      {!!push.data?.devices && publicKey && (
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              const { sent, failed } = await api<{ sent: number; failed: number }>("/api/push/test", "POST");
              return `Test sent to ${sent} device${sent === 1 ? "" : "s"}${failed ? `, ${failed} failed` : ""}`;
            })
          }
        >
          Send test notification
        </Button>
      )}
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}
