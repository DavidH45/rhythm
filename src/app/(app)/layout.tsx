import type { ReactNode } from "react";
import { MotionProvider } from "@/components/motion-provider";
import { PrivacyGuard } from "@/components/privacy-guard";
import { SyncStatus } from "@/components/sync/sync-status";
import { TabBar } from "@/components/tab-bar";
import { requireOwnerPage } from "@/lib/server/access";

export const dynamic = "force-dynamic";

// The layout check is for navigation only. Layouts do not re-run on every
// request, so any page or handler that reads data must check access itself.
export default async function AppLayout({ children }: { children: ReactNode }) {
  await requireOwnerPage();
  return (
    <div className="min-h-dvh pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
      <SyncStatus />
      <MotionProvider>{children}</MotionProvider>
      <PrivacyGuard />
      <TabBar />
    </div>
  );
}
