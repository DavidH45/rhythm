import { getAccess, json, withOwner } from "@/lib/server/access";
import { listGoals } from "@/lib/server/goals";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await listGoals(await getAccess(session))));
