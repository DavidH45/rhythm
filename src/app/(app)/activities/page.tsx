import { ManageView } from "@/components/tracking/manage-view";
import { requireOwnerPage } from "@/lib/server/access";

export default async function ActivitiesPage() {
  await requireOwnerPage();
  return <ManageView />;
}
