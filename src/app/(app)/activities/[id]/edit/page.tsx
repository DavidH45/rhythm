import { ActivityForm } from "@/components/tracking/activity-form";
import { requireOwnerPage } from "@/lib/server/access";

export default async function EditActivityPage({ params }: { params: Promise<{ id: string }> }) {
  await requireOwnerPage();
  return <ActivityForm id={(await params).id} />;
}
