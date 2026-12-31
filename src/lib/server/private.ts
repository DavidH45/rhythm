// Server only. Private content needs a fresh passkey check on top of sign-in.
// The unlock belongs to one session, so signing out or revoking it locks too.
import { randomUUID } from "node:crypto";
import {
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type AuthenticatorTransportFuture,
} from "@simplewebauthn/server";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { getAuthEnv } from "@/lib/env";
import { checkConfirm, passwordEnabled, pinEnabled } from "@/lib/password";
import { AccessError, getAccess, requirePrivateAccess, type OwnerSession } from "@/lib/server/access";
import type { PrivacyDto, PrivacyUpdate } from "@/lib/tracking/schemas";

/** An unlock never outlives this, however active the owner is. */
export const UNLOCK_MAX_MS = 15 * 60 * 1000;
const CHALLENGE_MS = 5 * 60 * 1000;

const challengeKey = (session: OwnerSession) => `unlock:${session.session.id}`;

function until(since: Date, inactivityMinutes: number | null | undefined): Date {
  const max = since.getTime() + UNLOCK_MAX_MS;
  return new Date(inactivityMinutes ? Math.min(max, Date.now() + inactivityMinutes * 60_000) : max);
}

const getSettings = () => getDb().ownerSettings.findUnique({ where: { userId: OWNER_ID } });

export async function privacyStatus(session: OwnerSession): Promise<PrivacyDto> {
  const [row, settings] = await Promise.all([
    getDb().session.findUnique({ where: { id: session.session.id }, select: { privateUntil: true } }),
    getSettings(),
  ]);
  const unlocked = !!row?.privateUntil && row.privateUntil > new Date();
  return {
    unlocked,
    remainingMs: unlocked ? row!.privateUntil!.getTime() - Date.now() : null,
    discreetMode: settings?.discreetMode ?? false,
    excludePrivateFromStats: settings?.excludePrivateFromStats ?? false,
    inactivityLockMinutes: settings?.inactivityLockMinutes ?? null,
  };
}

export async function unlockOptions(session: OwnerSession) {
  if (passwordEnabled()) return { password: true, pin: pinEnabled() };
  const db = getDb();
  const passkeys = await db.passkey.findMany({ where: { userId: OWNER_ID } });
  const options = await generateAuthenticationOptions({
    rpID: getAuthEnv().PASSKEY_RP_ID,
    userVerification: "required",
    allowCredentials: passkeys.map((p) => ({
      id: p.credentialID,
      transports: p.transports?.split(",") as AuthenticatorTransportFuture[] | undefined,
    })),
  });
  await db.verification.deleteMany({ where: { identifier: challengeKey(session) } });
  await db.verification.create({
    data: {
      id: randomUUID(),
      identifier: challengeKey(session),
      value: options.challenge,
      expiresAt: new Date(Date.now() + CHALLENGE_MS),
    },
  });
  return options;
}

/** A fresh passkey check against this session's pending challenge. Throws unless it passes. */
export async function verifyPasskey(session: OwnerSession, response: AuthenticationResponseJSON): Promise<void> {
  const db = getDb();
  const env = getAuthEnv();
  const failed = () => new AccessError(403, "Passkey check failed");

  const challenge = await db.verification.findFirst({
    where: { identifier: challengeKey(session), expiresAt: { gt: new Date() } },
  });
  // Single use, even if verification fails or two requests race.
  if (!challenge || (await db.verification.deleteMany({ where: { id: challenge.id } })).count !== 1) throw failed();

  const passkey = await db.passkey.findFirst({ where: { credentialID: String(response?.id), userId: OWNER_ID } });
  if (!passkey) throw failed();

  const result = await verifyAuthenticationResponse({
    response,
    expectedChallenge: challenge.value,
    expectedOrigin: env.BETTER_AUTH_URL,
    expectedRPID: env.PASSKEY_RP_ID,
    requireUserVerification: true,
    credential: {
      id: passkey.credentialID,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64")),
      counter: passkey.counter,
    },
  }).catch(() => null);
  if (!result?.verified) throw failed();

  await db.passkey.update({ where: { id: passkey.id }, data: { counter: result.authenticationInfo.newCounter } });
}

/** Proof of presence: a passkey response, or, where a password is configured, the PIN (or the password without one). */
export type Proof = { response: AuthenticationResponseJSON } | { password: string };

export async function verifyOwner(session: OwnerSession, proof: Proof): Promise<void> {
  if ("response" in proof) return verifyPasskey(session, proof.response);
  const result = checkConfirm(proof.password);
  if (result === "limited") throw new AccessError(429, "Too many tries. Wait a minute.");
  if (result !== "ok") throw new AccessError(403, pinEnabled() ? "Wrong PIN" : "Wrong password");
}

export async function unlock(session: OwnerSession, proof: Proof): Promise<PrivacyDto> {
  await verifyOwner(session, proof);
  const db = getDb();
  const since = new Date();
  const settings = await getSettings();
  await db.session.update({
    where: { id: session.session.id },
    data: { privateSince: since, privateUntil: until(since, settings?.inactivityLockMinutes) },
  });
  return privacyStatus(session);
}

export async function lock(session: OwnerSession): Promise<PrivacyDto> {
  await getDb().session.updateMany({
    where: { id: session.session.id },
    data: { privateSince: null, privateUntil: null },
  });
  return privacyStatus(session);
}

/** The owner is still interacting: push the inactivity deadline back. Never revives an expired unlock. */
export async function touch(session: OwnerSession): Promise<PrivacyDto> {
  const db = getDb();
  const settings = await getSettings();
  const where = { id: session.session.id, privateUntil: { gt: new Date() } };
  const row = await db.session.findFirst({ where, select: { privateSince: true } });
  if (row?.privateSince && settings?.inactivityLockMinutes) {
    await db.session.updateMany({ where, data: { privateUntil: until(row.privateSince, settings.inactivityLockMinutes) } });
  }
  return privacyStatus(session);
}

/** Anything that weakens protection needs an unlock. Turning Discreet Mode on does not. */
export async function updatePrivacy(session: OwnerSession, input: PrivacyUpdate): Promise<PrivacyDto> {
  const onlyHides = Object.keys(input).every((k) => k === "discreetMode") && input.discreetMode === true;
  if (!onlyHides) await requirePrivateAccess(session);
  await getDb().ownerSettings.upsert({
    where: { userId: OWNER_ID },
    create: { userId: OWNER_ID, ...input },
    update: input,
  });
  // A shorter inactivity lock applies at once.
  if (input.inactivityLockMinutes && (await getAccess(session)).includePrivate) return touch(session);
  return privacyStatus(session);
}
