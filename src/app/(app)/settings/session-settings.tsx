"use client";

import { Smartphone } from "lucide-react";
import { Panel } from "@/components/ui/panel";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { disablePush } from "@/lib/client/push";
import { clearLocal, flush, outboxEntries } from "@/lib/client/sync";

type SessionRow = { token: string; userAgent?: string | null; createdAt: Date };

function deviceName(userAgent?: string | null) {
  return userAgent?.match(/iPhone|iPad|Android|Macintosh|Windows|Linux/)?.[0] ?? "Unknown device";
}

export function SessionSettings({ currentToken }: { currentToken: string }) {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [message, setMessage] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    void authClient.listSessions().then(({ data, error }) => {
      if (!active) return;
      if (error) setMessage("Sign out and back in to manage other sessions.");
      else setSessions(data ?? []);
    });
    return () => {
      active = false;
    };
  }, [reload]);

  async function revoke(token: string) {
    const { error } = await authClient.revokeSession({ token });
    setMessage(error ? "Could not revoke. Sign out and back in, then retry." : "Session revoked.");
    setReload((n) => n + 1);
  }

  async function signOut(everywhere: boolean) {
    // Signing out clears this device, so unsent changes get one last chance.
    await flush().catch(() => {});
    const unsent = (await outboxEntries().catch(() => [])).length;
    if (unsent && !window.confirm(`${unsent} unsynced changes will be discarded. Sign out anyway?`)) return;
    // A signed-out device stops receiving reminders.
    await disablePush().catch(() => {});
    if (everywhere) {
      const { error } = await authClient.revokeSessions();
      if (error) return setMessage("Could not sign out everywhere. Sign out and back in, then retry.");
    } else {
      const { error } = await authClient.signOut();
      if (error) return setMessage("Could not sign out. Check your connection.");
    }
    await clearLocal().catch(() => {});
    // A full load drops any personal data held in memory.
    window.location.replace("/sign-in");
  }

  return (
    <Panel title="Sessions" icon={Smartphone}>
      <ul className="flex flex-col gap-2">
        {sessions.map((session) => (
          <li key={session.token} className="flex items-center justify-between gap-3">
            <span className="text-sm">
              {deviceName(session.userAgent)}
              <span className="block text-muted-foreground">
                Signed in {new Date(session.createdAt).toLocaleDateString()}
                {session.token === currentToken && " · this device"}
              </span>
            </span>
            {session.token !== currentToken && (
              <Button variant="secondary" onClick={() => void revoke(session.token)}>
                Revoke
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Button variant="secondary" onClick={() => void signOut(false)}>
        Sign out
      </Button>
      <Button variant="ghost" onClick={() => void signOut(true)}>
        Sign out everywhere
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {message}
      </p>
    </Panel>
  );
}
