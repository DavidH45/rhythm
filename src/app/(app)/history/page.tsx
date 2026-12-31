import { HistoryView } from "@/components/history/history-view";
import { requireOwnerPage } from "@/lib/server/access";

export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireOwnerPage();
  const params = await searchParams;
  const value = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  return (
    <HistoryView key={`${value("activity")}:${value("category")}`} activityId={value("activity")} categoryId={value("category")} />
  );
}
