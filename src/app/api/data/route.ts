// Export and delete everything. Each needs an unlocked session and its own fresh
// passkey (or password) check; deletion also needs the typed confirmation.
import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { json, readBody, requirePrivateAccess, withOwner } from "@/lib/server/access";
import { deleteAllData, exportData } from "@/lib/server/data";
import { unlockOptions, verifyOwner } from "@/lib/server/private";

export const dynamic = "force-dynamic";

// Shape is checked by the WebAuthn library.
const proof = { response: z.looseObject({ id: z.string() }).optional(), password: z.string().max(200).optional() };
const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("options") }),
  z.strictObject({ action: z.literal("export"), ...proof }),
  z.strictObject({ action: z.literal("delete"), ...proof, confirm: z.literal("DELETE") }),
]);

export const POST = withOwner(async (request, session) => {
  const body = await readBody(request, action);
  await requirePrivateAccess(session);
  if (body.action === "options") return json(await unlockOptions(session));
  const response = body.response as unknown as AuthenticationResponseJSON | undefined;
  await verifyOwner(session, response ? { response } : { password: body.password ?? "" });
  if (body.action === "export") return json(await exportData());
  await deleteAllData();
  return json({ deleted: true });
});
