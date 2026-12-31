"use client";

import { usePathname } from "next/navigation";
import {
  ActivitiesSkeleton,
  ActivitySkeleton,
  FormSkeleton,
  HistorySkeleton,
  HomeSkeleton,
  InsightsSkeleton,
  SettingsSkeleton,
} from "@/components/skeletons";

export default function Loading() {
  const path = usePathname();
  if (path === "/history") return <HistorySkeleton />;
  if (path === "/insights") return <InsightsSkeleton />;
  if (path === "/settings") return <SettingsSkeleton />;
  if (path === "/activities") return <ActivitiesSkeleton />;
  if (path === "/activities/new" || path.endsWith("/edit")) return <FormSkeleton />;
  if (path.startsWith("/activities/")) return <ActivitySkeleton />;
  return <HomeSkeleton />;
}
