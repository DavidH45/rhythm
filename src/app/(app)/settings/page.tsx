import type { ReactNode } from "react";
import { Page } from "@/components/page";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { requireOwnerPage } from "@/lib/server/access";
import { DataSettings } from "./data-settings";
import { GoalSettings } from "./goal-settings";
import { NotificationSettings } from "./notification-settings";
import { PrivacySettings } from "./privacy-settings";
import { ReminderSettings } from "./reminder-settings";
import { SessionSettings } from "./session-settings";
import { ShortcutSettings } from "./shortcut-settings";
import { TimeZoneSettings } from "./time-zone-settings";

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <p aria-hidden className="px-1 text-sm font-medium text-muted-foreground">
        {label}
      </p>
      {children}
    </section>
  );
}

export default async function SettingsPage() {
  const { session } = await requireOwnerPage();
  const settings = await getDb().ownerSettings.findUnique({ where: { userId: OWNER_ID } });
  return (
    <Page title="Settings">
      <PrivacySettings />
      <Group label="Tracking">
        <GoalSettings />
        <ReminderSettings />
        <NotificationSettings />
        <ShortcutSettings />
        <TimeZoneSettings initial={settings?.timeZone ?? "UTC"} />
      </Group>
      <Group label="Account">
        <DataSettings />
        <SessionSettings currentToken={session.token} />
      </Group>
    </Page>
  );
}
