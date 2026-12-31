import { z } from "zod";
import { AccessError, getAccess, json, withOwner } from "@/lib/server/access";
import { getInsights } from "@/lib/server/insights";

export const dynamic = "force-dynamic";

const insightsQuery = z.strictObject({ activity: z.uuid().optional(), compare: z.uuid().optional() });

export const GET = withOwner(async (request, session) => {
  const query = insightsQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new AccessError(400, "Invalid request");
  return json(await getInsights(await getAccess(session), query.data));
});
