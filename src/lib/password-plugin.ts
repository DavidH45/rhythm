// Server only. POST /api/auth/sign-in/password, giving the same session a passkey does.
import type { BetterAuthPlugin } from "better-auth";
import { APIError, createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { ensureOwner, OWNER_ID } from "@/lib/enrollment";
import { checkSignIn } from "@/lib/password";

export const ownerPassword = () =>
  ({
    id: "owner-password",
    endpoints: {
      signInOwnerPassword: createAuthEndpoint(
        "/sign-in/password",
        { method: "POST", body: z.object({ password: z.string().max(200), pin: z.string().max(4).default("") }) },
        async (ctx) => {
          const result = checkSignIn(ctx.body.password, ctx.body.pin);
          if (result === "limited") throw new APIError("TOO_MANY_REQUESTS", { message: "Too many tries. Wait a minute." });
          if (result !== "ok") throw new APIError("UNAUTHORIZED", { message: "Wrong password or PIN" });
          await ensureOwner(getDb());
          const user = await ctx.context.internalAdapter.findUserById(OWNER_ID);
          const session = await ctx.context.internalAdapter.createSession(OWNER_ID);
          await setSessionCookie(ctx, { session, user: user! });
          return ctx.json({ ok: true });
        },
      ),
    },
  }) satisfies BetterAuthPlugin;
