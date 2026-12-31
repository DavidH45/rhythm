import { getAccess, json, readBody, withOwner } from "@/lib/server/access";
import { createLog } from "@/lib/server/tracking";
import { logCreate } from "@/lib/tracking/schemas";

export const POST = withOwner(async (request, session) => {
  const input = await readBody(request, logCreate);
  const { log, created } = await createLog(await getAccess(session), input);
  return json(log, created ? 201 : 200);
});
