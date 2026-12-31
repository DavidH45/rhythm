import { json, paramId, withOwner } from "@/lib/server/access";
import { revokeToken } from "@/lib/server/automation";

export const DELETE = withOwner<{ params: Promise<{ id: string }> }>(async (_request, _session, context) => {
  await revokeToken(await paramId(context));
  return json({ ok: true });
});
