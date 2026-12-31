import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient } from "@/generated/prisma/client";

export const OWNER_ID = "owner";
export const CODE_TTL_MS = 10 * 60 * 1000;

// Crockford base32: no I, L, O or U to mistype.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

const hashCode = (code: string) => createHash("sha256").update(normalizeCode(code)).digest("hex");

export class OwnerExistsError extends Error {}

/**
 * Issue a single-use code for first passkey enrollment.
 * `recover` removes every passkey, session, push subscription and Shortcut token first
 * (lost device); data is kept.
 */
export async function issueEnrollmentCode(db: PrismaClient, { recover = false } = {}) {
  const raw = Array.from(randomBytes(20), (b) => ALPHABET[b % 32]).join("");
  const code = raw.match(/.{4}/g)!.join("-");
  const data = { codeHash: hashCode(code), expiresAt: new Date(Date.now() + CODE_TTL_MS) };

  await db.$transaction(async (tx) => {
    if (recover) {
      await tx.session.deleteMany();
      await tx.passkey.deleteMany();
      await tx.verification.deleteMany();
      // The lost device also holds notification and Shortcut credentials.
      await tx.pushSubscription.deleteMany();
      await tx.automationToken.deleteMany();
    } else if ((await tx.passkey.count()) > 0) {
      throw new OwnerExistsError("An owner passkey already exists.");
    }
    await tx.enrollmentCode.upsert({ where: { id: 1 }, create: data, update: data });
  });

  return { code, expiresAt: data.expiresAt };
}

/** True if the code could be used now. Does not consume it. */
export async function isEnrollmentCodeValid(db: PrismaClient, code: string): Promise<boolean> {
  if ((await db.passkey.count()) > 0) return false;
  const match = await db.enrollmentCode.count({
    where: { codeHash: hashCode(code), expiresAt: { gt: new Date() } },
  });
  return match === 1;
}

/** Atomically consume the code and ensure the owner account exists. */
export async function consumeEnrollmentCode(db: PrismaClient, code: string): Promise<boolean> {
  return db.$transaction(async (tx) => {
    if ((await tx.passkey.count()) > 0) return false;
    const { count } = await tx.enrollmentCode.deleteMany({
      where: { codeHash: hashCode(code), expiresAt: { gt: new Date() } },
    });
    if (count !== 1) return false;
    await ensureOwner(tx);
    return true;
  });
}

export async function ensureOwner(db: Pick<PrismaClient, "user" | "ownerSettings">): Promise<void> {
  await db.user.upsert({
    where: { id: OWNER_ID },
    create: { id: OWNER_ID, name: "Owner", email: "owner@rhythm.invalid", emailVerified: true },
    update: {},
  });
  await db.ownerSettings.upsert({ where: { userId: OWNER_ID }, create: { userId: OWNER_ID }, update: {} });
}
