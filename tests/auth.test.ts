import { afterAll, describe, expect, it } from "vitest";
import { GET as health } from "@/app/api/health/route";
import { GET as getSettings, PATCH as patchSettings } from "@/app/api/settings/route";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { consumeEnrollmentCode, issueEnrollmentCode, OwnerExistsError } from "@/lib/enrollment";
import { getOwnerSession, hasPrivateAccess, requirePrivateAccess } from "@/lib/server/access";
import { createAuthenticator } from "./authenticator";

const ORIGIN = "http://localhost:3000";
const db = getDb();
const device = createAuthenticator();

/** A browser with its own cookie jar, talking to the real auth handler. */
function browser() {
  const jar = new Map<string, string>();
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  async function call(path: string, body?: unknown) {
    const response = await getAuth().handler(
      new Request(`${ORIGIN}/api/auth${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { origin: ORIGIN, cookie: cookie(), "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const [name, ...value] = pair.split("=");
      if (value.join("=")) jar.set(name, value.join("="));
      else jar.delete(name);
    }
    return { status: response.status, data: await response.json().catch(() => null) };
  }
  const options = (code?: string) =>
    call(`/passkey/generate-register-options${code ? `?context=${encodeURIComponent(code)}` : ""}`);
  return {
    call,
    cookie,
    options,
    async enroll(code: string, authenticator = device) {
      const start = await options(code);
      if (start.status !== 200) return start;
      return call("/passkey/verify-registration", {
        response: authenticator.register(start.data),
        createSession: true,
      });
    },
    async signIn(authenticator = device) {
      const start = await call("/passkey/generate-authenticate-options");
      return call("/passkey/verify-authentication", { response: authenticator.authenticate(start.data) });
    },
  };
}

const api = (cookie: string, init: RequestInit = {}) =>
  new Request(`${ORIGIN}/api/settings`, { ...init, headers: { cookie, ...init.headers } });

const owner = browser();
let usedCode = "";

afterAll(() => db.$disconnect());

describe("health", () => {
  it("reports readiness only", async () => {
    const response = await health();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "ok" });
    expect(response.headers.get("cache-control")).toBe("no-store");
  });
});

describe("before enrollment", () => {
  it("denies signed-out API access without caching it", async () => {
    const response = await getSettings(api(""));
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("blocks registration without a valid code", async () => {
    expect((await browser().options()).status).toBe(403);
    expect((await browser().options("WRONG-CODE")).status).toBe(403);
    expect(await db.user.count()).toBe(0);
  });

  it("has no public sign-up", async () => {
    const response = await browser().call("/sign-up/email", {
      email: "intruder@example.com",
      password: "synthetic-password",
      name: "Intruder",
    });
    expect(response.status).toBe(404);
    expect(await db.user.count()).toBe(0);
  });

  it("rejects an expired code and a replaced code", async () => {
    const first = await issueEnrollmentCode(db);
    const second = await issueEnrollmentCode(db);
    expect((await browser().options(first.code)).status).toBe(403);
    await db.enrollmentCode.update({ where: { id: 1 }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await browser().options(second.code)).status).toBe(403);
  });

  it("lets only one of two concurrent uses consume a code", async () => {
    const { code } = await issueEnrollmentCode(db);
    const results = await Promise.all([consumeEnrollmentCode(db, code), consumeEnrollmentCode(db, code)]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });
});

describe("enrollment", () => {
  it("enrolls the first passkey with a code and signs in", async () => {
    usedCode = (await issueEnrollmentCode(db)).code;
    // Typed loosely, as a person might.
    const result = await owner.enroll(usedCode.toLowerCase().replaceAll("-", " "));
    expect(result.status).toBe(200);
    expect(await db.passkey.count()).toBe(1);
    expect((await getSettings(api(owner.cookie()))).status).toBe(200);
  });

  it("rejects reuse and a second owner", async () => {
    expect((await browser().enroll(usedCode, createAuthenticator())).status).toBe(403);
    await expect(issueEnrollmentCode(db)).rejects.toBeInstanceOf(OwnerExistsError);
    // Being signed in does not allow adding a passkey without a code.
    const extra = await owner.call("/passkey/generate-register-options");
    const added = await owner.call("/passkey/verify-registration", {
      response: createAuthenticator().register(extra.data),
    });
    expect(added.status).toBe(403);
    expect(await db.passkey.count()).toBe(1);
    await expect(
      db.user.create({ data: { id: "second", name: "Second", email: "second@example.com" } }),
    ).rejects.toThrow();
  });
});

describe("signed in", () => {
  it("validates the time zone and rejects cross-origin writes", async () => {
    const patch = (timeZone: string, origin = ORIGIN) =>
      patchSettings(
        api(owner.cookie(), {
          method: "PATCH",
          headers: { origin, "content-type": "application/json" },
          body: JSON.stringify({ timeZone }),
        }),
      );
    expect((await patch("Europe/London")).status).toBe(200);
    expect((await patch("Mars/Olympus")).status).toBe(400);
    expect((await patch("+01:00")).status).toBe(400);
    expect((await patch("Europe/Paris", "https://evil.example")).status).toBe(403);
    expect(await (await getSettings(api(owner.cookie()))).json()).toEqual({ timeZone: "Europe/London" });
  });

  it("denies private access", async () => {
    const session = (await getOwnerSession(new Headers({ cookie: owner.cookie() })))!;
    expect(await hasPrivateAccess(session)).toBe(false);
    await expect(requirePrivateAccess(session)).rejects.toMatchObject({ status: 403 });
  });

  it("revokes the session on sign-out, then signs in with the passkey", async () => {
    const stolen = owner.cookie();
    expect((await owner.call("/sign-out", {})).status).toBe(200);
    expect((await getSettings(api(stolen))).status).toBe(401);
    expect((await owner.signIn()).status).toBe(200);
    expect((await getSettings(api(owner.cookie()))).status).toBe(200);
  });

  it("revokes other sessions", async () => {
    const other = browser();
    expect((await other.signIn()).status).toBe(200);
    expect((await owner.call("/revoke-other-sessions", {})).status).toBe(200);
    expect((await getSettings(api(other.cookie()))).status).toBe(401);
    expect((await getSettings(api(owner.cookie()))).status).toBe(200);
  });
});

describe("lost device recovery", () => {
  it("removes old credentials and sessions, then enrolls a new device", async () => {
    const { code } = await issueEnrollmentCode(db, { recover: true });
    expect((await getSettings(api(owner.cookie()))).status).toBe(401);
    expect((await browser().signIn()).status).toBe(401);
    const replacement = browser();
    expect((await replacement.enroll(code, createAuthenticator())).status).toBe(200);
    expect(await db.user.count()).toBe(1);
    const settings = await getSettings(api(replacement.cookie()));
    expect(await settings.json()).toEqual({ timeZone: "Europe/London" });
  });
});
