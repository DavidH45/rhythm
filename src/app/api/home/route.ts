import { getAccess, json, withOwner } from "@/lib/server/access";
import { getHome } from "@/lib/server/tracking";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await getHome(await getAccess(session))));
