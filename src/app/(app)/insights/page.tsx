import { InsightsView } from "@/components/insights/insights-view";
import { requireOwnerPage } from "@/lib/server/access";

export default async function InsightsPage({ searchParams }: { searchParams: Promise<{ activity?: string }> }) {
  await requireOwnerPage();
  const { activity } = await searchParams;
  return <InsightsView initial={typeof activity === "string" ? activity : ""} />;
}
