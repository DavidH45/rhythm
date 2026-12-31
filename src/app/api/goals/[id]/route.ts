import { getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { deleteGoal, saveGoal } from "@/lib/server/goals";
import { goalSave } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** `id` is the activity's: there is at most one goal each. */
export const PUT = withOwner<Context>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, goalSave);
  return json(await saveGoal(await getAccess(session), id, input));
});

export const DELETE = withOwner<Context>(async (_request, session, context) => {
  await deleteGoal(await getAccess(session), await paramId(context));
  return json({ ok: true });
});
