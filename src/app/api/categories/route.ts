import { getAccess, json, readBody, withOwner } from "@/lib/server/access";
import { createCategory } from "@/lib/server/tracking";
import { categoryCreate } from "@/lib/tracking/schemas";

export const POST = withOwner(async (request, session) => {
  const input = await readBody(request, categoryCreate);
  return json(await createCategory(await getAccess(session), input));
});
