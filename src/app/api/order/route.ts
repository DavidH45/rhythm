import { getAccess, json, readBody, withOwner } from "@/lib/server/access";
import { reorder } from "@/lib/server/tracking";
import { orderUpdate } from "@/lib/tracking/schemas";

export const PUT = withOwner(async (request, session) => {
  const input = await readBody(request, orderUpdate);
  await reorder(await getAccess(session), input);
  return json({ ok: true });
});
