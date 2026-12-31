import { getDb } from "@/lib/db";
import { json, readBody, withOwner } from "@/lib/server/access";
import { getVapid, subscribe, unsubscribe } from "@/lib/server/push";
import { pushSubscribe, pushUnsubscribe } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

/** Only the public key ever leaves the server. */
export const GET = withOwner(async () =>
  json({ publicKey: getVapid()?.publicKey ?? null, devices: await getDb().pushSubscription.count() }),
);

export const POST = withOwner(async (request) => {
  await subscribe(await readBody(request, pushSubscribe));
  return json({ ok: true });
});

export const DELETE = withOwner(async (request) => {
  await unsubscribe((await readBody(request, pushUnsubscribe)).endpoint);
  return json({ ok: true });
});
