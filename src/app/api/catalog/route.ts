import { getAccess, json, withOwner } from "@/lib/server/access";
import { getCatalog } from "@/lib/server/tracking";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await getCatalog(await getAccess(session))));
