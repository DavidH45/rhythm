import { AccessError, getAccess, json, withOwner } from "@/lib/server/access";
import { getHistory } from "@/lib/server/history";
import { historyQuery } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (request, session) => {
  const query = historyQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new AccessError(400, "Invalid request");
  return json(await getHistory(await getAccess(session), query.data));
});
