import { getAccess, json, readBody, withOwner } from "@/lib/server/access";
import { issueToken, listTokens } from "@/lib/server/automation";
import { tokenCreate } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

export const GET = withOwner(async (_request, session) => json(await listTokens(await getAccess(session))));

export const POST = withOwner(async (request, session) => {
  const input = await readBody(request, tokenCreate);
  return json(await issueToken(await getAccess(session), input), 201);
});
