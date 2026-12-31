import { ActivityDetail } from "@/components/tracking/activity-detail";
import { requireOwnerPage } from "@/lib/server/access";

export default async function ActivityPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwnerPage();
  return <ActivityDetail id={(await params).id} />;
}
