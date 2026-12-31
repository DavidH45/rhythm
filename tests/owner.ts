// A signed-in owner for tests, enrolled through the real auth handler.
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { issueEnrollmentCode } from "@/lib/enrollment";
import { createAuthenticator } from "./authenticator";

export const ORIGIN = "http://localhost:3000";

async function auth(path: string, cookie: string, body?: unknown) {
  const response = await getAuth().handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  if (!response.ok) throw new Error(`auth ${path} failed: ${response.status}`);
  const cookies = response.headers.getSetCookie().map((c) => c.split(";")[0]);
  return { cookie: [cookie, ...cookies].filter(Boolean).join("; "), data: await response.json() };
}

export async function createOwner() {
  const device = createAuthenticator();
  const { code } = await issueEnrollmentCode(getDb());
  const start = await auth(`/passkey/generate-register-options?context=${encodeURIComponent(code)}`, "");
  const done = await auth("/passkey/verify-registration", start.cookie, {
    response: device.register(start.data),
    createSession: true,
  });
  return {
    device,
    cookie: done.cookie,
    /** A second, separate session for the same owner. */
    async signInAgain() {
      const options = await auth("/passkey/generate-authenticate-options", "");
      const signedIn = await auth("/passkey/verify-authentication", options.cookie, {
        response: device.authenticate(options.data),
      });
      return signedIn.cookie;
    },
  };
}

export type TestOwner = Awaited<ReturnType<typeof createOwner>>;
