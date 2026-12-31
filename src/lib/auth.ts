import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/lib/db";
import { consumeEnrollmentCode, isEnrollmentCodeValid, OWNER_ID } from "@/lib/enrollment";
import { getAuthEnv } from "@/lib/env";
import { appOrigins } from "@/lib/origins";
import { ownerPassword } from "@/lib/password-plugin";

const rejected = () => new APIError("FORBIDDEN", { message: "Enrollment code is invalid, expired or already used." });

function createAuth() {
  const env = getAuthEnv();
  const db = getDb();

  return betterAuth({
    appName: "Rhythm",
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: prismaAdapter(db, { provider: "postgresql" }),
    trustedOrigins: appOrigins(),
    // No social or email sign-up: passkeys, or the optional owner password, are the only ways in.
    emailAndPassword: { enabled: false },
    disabledPaths: ["/sign-up/email", "/sign-in/email", "/sign-in/social", "/update-user", "/delete-user"],
    session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
    telemetry: { enabled: false },
    plugins: [
      passkey({
        rpID: env.PASSKEY_RP_ID,
        rpName: "Rhythm",
        origin: env.BETTER_AUTH_URL,
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
        registration: {
          requireSession: false,
          resolveUser: async ({ context }) => {
            if (!context || !(await isEnrollmentCodeValid(db, context))) throw rejected();
            return { id: OWNER_ID, name: "Owner" };
          },
          // Runs for every registration, including signed-in ones: a code is always required.
          afterVerification: async ({ context }) => {
            if (!context || !(await consumeEnrollmentCode(db, context))) throw rejected();
            return { userId: OWNER_ID };
          },
        },
      }),
      ownerPassword(),
      nextCookies(), // keep last
    ],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (instance ??= createAuth());
}
