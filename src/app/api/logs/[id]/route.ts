import { AccessError, getAccess, json, paramId, readBody, withOwner } from "@/lib/server/access";
import { deleteLog, updateLog } from "@/lib/server/tracking";
import { logUpdate } from "@/lib/tracking/schemas";
import { z } from "zod";

type Context = { params: Promise<{ id: string }> };

export const PATCH = withOwner<Context>(async (request, session, context) => {
  const id = await paramId(context);
  const input = await readBody(request, logUpdate);
  return json(await updateLog(await getAccess(session), id, input));
});

export const DELETE = withOwner<Context>(async (request, session, context) => {
  const id = await paramId(context);
  const mutation = new URL(request.url).searchParams.get("mutation");
  if (mutation !== null && !z.uuid().safeParse(mutation).success) throw new AccessError(400, "Invalid mutation");
  return json(await deleteLog(await getAccess(session), id, mutation ?? undefined));
});
