import { getAccess, json, readBody, withOwner } from "@/lib/server/access";
import { createActivity } from "@/lib/server/tracking";
import { activityCreate } from "@/lib/tracking/schemas";

export const POST = withOwner(async (request, session) => {
  const input = await readBody(request, activityCreate);
  return json(await createActivity(await getAccess(session), input));
});
