import { ActivityForm } from "@/components/tracking/activity-form";
import { requireOwnerPage } from "@/lib/server/access";

export default async function NewActivityPage() {
  await requireOwnerPage();
  return <ActivityForm />;
}
