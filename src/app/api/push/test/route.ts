import { json, withOwner } from "@/lib/server/access";
import { sendTest } from "@/lib/server/push";

export const POST = withOwner(async () => json(await sendTest()));
