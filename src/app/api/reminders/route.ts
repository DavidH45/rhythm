import { getAccess, json, withOwner } from "@/lib/server/access";
import { listReminders } from "@/lib/server/reminders";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await listReminders(await getAccess(session))));
