import { HomeView } from "@/components/tracking/home-view";
import { requireOwnerPage } from "@/lib/server/access";

export default async function HomePage() {
  await requireOwnerPage();
  return <HomeView />;
}
