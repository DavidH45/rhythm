import { getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { updateCategory } from "@/lib/server/tracking";
import { categoryUpdate } from "@/lib/tracking/schemas";

export const PATCH = withOwner<{ params: Promise<{ id: string }> }>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, categoryUpdate);
  return json(await updateCategory(await getAccess(session), id, input));
});
