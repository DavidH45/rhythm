import { AccessError, getAccess, json, withOwner } from "@/lib/server/access";
import { getCalendar } from "@/lib/server/history";
import { calendarQuery } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (request, session) => {
  const query = calendarQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new AccessError(400, "Invalid request");
  return json(await getCalendar(await getAccess(session), query.data));
});
