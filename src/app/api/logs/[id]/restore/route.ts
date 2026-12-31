import { getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { restoreLog } from "@/lib/server/tracking";
import { logRestore } from "@/lib/tracking/schemas";

export const POST = withOwner<{ params: Promise<{ id: string }> }>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, logRestore);
  return json(await restoreLog(await getAccess(session), id, input));
});
