import type { AuthenticationResponseJSON } from "@simplewebauthn/server";
import { z } from "zod";
import { json, readBody, withOwner } from "@/lib/server/access";
import { lock, privacyStatus, touch, unlock, unlockOptions, updatePrivacy } from "@/lib/server/private";
import { privacyUpdate } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

const action = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("options") }),
  // Shape is checked by the WebAuthn library.
  z.strictObject({ action: z.literal("verify"), response: z.looseObject({ id: z.string() }) }),
  z.strictObject({ action: z.literal("password"), password: z.string().max(200) }),
  z.strictObject({ action: z.literal("lock") }),
  z.strictObject({ action: z.literal("touch") }),
]);

export const GET = withOwner(async (_request, session) => json(await privacyStatus(session)));

export const POST = withOwner(async (request, session) => {
  const body = await readBody(request, action);
  if (body.action === "options") return json(await unlockOptions(session));
  if (body.action === "lock") return json(await lock(session));
  if (body.action === "touch") return json(await touch(session));
  if (body.action === "password") return json(await unlock(session, { password: body.password }));
  return json(await unlock(session, { response: body.response as unknown as AuthenticationResponseJSON }));
});

export const PATCH = withOwner(async (request, session) =>
  json(await updatePrivacy(session, await readBody(request, privacyUpdate))),
);
