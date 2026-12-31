import { getAccess, json, withOwner } from "@/lib/server/access";
import { getOfflineSnapshot } from "@/lib/server/history";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await getOfflineSnapshot(await getAccess(session))));
