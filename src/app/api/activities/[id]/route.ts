import { getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { getActivityDetail, updateActivity } from "@/lib/server/tracking";
import { activityUpdate } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withOwner<Context>(async (_request, session, context) => {
  const id = await paramId(context);
  return json(await getActivityDetail(await getAccess(session), id));
});

export const PATCH = withOwner<Context>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, activityUpdate);
  return json(await updateActivity(await getAccess(session), id, input));
});
