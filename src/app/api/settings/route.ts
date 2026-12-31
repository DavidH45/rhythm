import { z } from "zod";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { json, withOwner } from "@/lib/server/access";
import { isValidTimeZone } from "@/lib/time-zone";

export const dynamic = "force-dynamic";

const body = z.strictObject({ timeZone: z.string().max(64).refine(isValidTimeZone) });
const select = { timeZone: true } as const;

export const GET = withOwner(async () => {
  const settings = await getDb().ownerSettings.findUnique({ where: { userId: OWNER_ID }, select });
  return json(settings ?? { timeZone: "UTC" });
});

export const PATCH = withOwner(async (request) => {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Enter a valid IANA time zone" }, 400);
  const settings = await getDb().ownerSettings.upsert({
    where: { userId: OWNER_ID },
    create: { userId: OWNER_ID, ...parsed.data },
    update: parsed.data,
    select,
  });
  return json(settings);
});
