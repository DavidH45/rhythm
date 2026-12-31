// Server only. Write-only credentials for Shortcuts and NFC: each can add logs
// to one activity that is not private, and nothing else.
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { AccessError, type Access } from "@/lib/server/access";
import { allow } from "@/lib/server/rate-limit";
import { activityScope, createLog } from "@/lib/server/tracking";
import type { ShortcutLog, TokenDto } from "@/lib/tracking/schemas";
import type { AutomationToken } from "@/generated/prisma/client";

const PER_TOKEN_PER_MINUTE = 30;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");

const toToken = (row: AutomationToken): TokenDto => ({
  id: row.id,
  activityId: row.activityId,
  name: row.name,
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
});

/** The secret is returned once and never stored. */
export async function issueToken(access: Access, input: { activityId: string; name: string }) {
  const activity = await getDb().activity.findFirst({
    where: { AND: [activityScope(access.includePrivate), { id: input.activityId }] },
    select: { isPrivate: true, category: { select: { isPrivate: true } } },
  });
  if (!activity) throw new AccessError(404, "Not found");
  if (activity.isPrivate || activity.category.isPrivate) {
    throw new AccessError(422, "Shortcuts cannot log private activities");
  }
  const token = `rhythm_${randomBytes(32).toString("base64url")}`;
  const row = await getDb().automationToken.create({ data: { ...input, tokenHash: hash(token) } });
  return { ...toToken(row), token };
}

export async function listTokens(access: Access): Promise<TokenDto[]> {
  const rows = await getDb().automationToken.findMany({
    where: { activity: activityScope(access.includePrivate) },
    orderBy: { createdAt: "asc" },
  });
  return rows.map(toToken);
}

/** Revoking never needs an unlock: it only takes access away. */
export async function revokeToken(id: string): Promise<void> {
  await getDb().automationToken.deleteMany({ where: { id } });
}

/** One log id per activity and request id, so a retry finds the first one. */
function logId(activityId: string, requestId: string): string {
  const hex = hash(`${activityId}:${requestId}`);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

export async function findToken(bearer: string): Promise<AutomationToken> {
  const row = await getDb().automationToken.findUnique({ where: { tokenHash: hash(bearer) } });
  if (!row) throw new AccessError(401, "Invalid token");
  if (!allow(`token:${row.id}`, PER_TOKEN_PER_MINUTE)) throw new AccessError(429, "Too many requests");
  return row;
}

export async function logWithToken(token: AutomationToken, input: ShortcutLog): Promise<{ created: boolean }> {
  if (input.activityId && input.activityId !== token.activityId) {
    throw new AccessError(403, "This token is for another activity");
  }
  const settings = await getDb().ownerSettings.findUnique({ where: { userId: OWNER_ID } });
  // A token never unlocks anything, so privacy is judged afresh on every request.
  const access: Access = {
    includePrivate: false,
    includePrivateInStats: false,
    discreetMode: false,
    timeZone: settings?.timeZone ?? "UTC",
  };
  const archived = await getDb().activity.count({
    where: { id: token.activityId, OR: [{ isArchived: true }, { category: { isArchived: true } }] },
  });
  if (archived) throw new AccessError(404, "Not found");

  const { requestId, source, occurredAt, value, durationSeconds } = input;
  const { created } = await createLog(
    access,
    { id: logId(token.activityId, requestId), activityId: token.activityId, occurredAt, value, durationSeconds },
    source ?? "SHORTCUT",
  );
  await getDb().automationToken.updateMany({ where: { id: token.id }, data: { lastUsedAt: new Date() } });
  return { created };
}
