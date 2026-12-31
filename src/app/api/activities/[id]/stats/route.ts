import { getAccess, json, paramId, withOwner } from "@/lib/server/access";
import { getActivityStats } from "@/lib/server/insights";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export const GET = withOwner<Context>(async (_request, session, context) =>
  json(await getActivityStats(await getAccess(session), await paramId(context))),
);
