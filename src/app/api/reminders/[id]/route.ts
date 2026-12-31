import { getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { deleteReminder, saveReminder } from "@/lib/server/reminders";
import { reminderSave } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

/** The client chooses the id, so a repeated save changes nothing. */
export const PUT = withOwner<Context>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, reminderSave);
  return json(await saveReminder(await getAccess(session), id, input));
});

export const DELETE = withOwner<Context>(async (_request, session, context) => {
  await deleteReminder(await getAccess(session), await paramId(context));
  return json({ ok: true });
});
