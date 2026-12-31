import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { POST as privatePost } from "@/app/api/private/route";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { configProblems } from "@/lib/config-check";
import { resetRateLimits } from "@/lib/server/rate-limit";

const ORIGIN = "http://localhost:3000";
const PHONE = "http://192.168.1.20:3000";
const PASSWORD = "synthetic-password";

const signIn = (password: string, origin = ORIGIN, pin?: string) =>
  getAuth().handler(
    new Request(`${origin}/api/auth/sign-in/password`, {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ password, pin }),
    }),
  );

beforeAll(() => {
  process.env.OWNER_PASSWORD = PASSWORD;
  process.env.DEV_ORIGINS = PHONE;
});
afterEach(resetRateLimits);
afterAll(async () => {
  delete process.env.OWNER_PASSWORD;
  delete process.env.OWNER_PIN;
  delete process.env.DEV_ORIGINS;
  await getDb().$disconnect();
});

describe("owner password", () => {
  it("rejects a wrong password, then limits guessing", async () => {
    for (let i = 0; i < 10; i++) expect((await signIn("wrong")).status).toBe(401);
    expect((await signIn(PASSWORD)).status).toBe(429);
  });

  it("signs in and unlocks private content from a network address", async () => {
    const response = await signIn(PASSWORD, PHONE);
    expect(response.status).toBe(200);
    const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const unlock = (password: string, origin = PHONE) =>
      privatePost(
        new Request(`${ORIGIN}/api/private`, {
          method: "POST",
          headers: { origin, cookie, "content-type": "application/json" },
          body: JSON.stringify({ action: "password", password }),
        }),
      );
    expect((await unlock("wrong")).status).toBe(403);
    expect((await unlock(PASSWORD, "http://evil.example")).status).toBe(403);
    expect((await (await unlock(PASSWORD)).json()).unlocked).toBe(true);
  });

  it("needs the PIN as well when one is set", async () => {
    process.env.OWNER_PIN = "0000";
    expect((await signIn(PASSWORD)).status).toBe(401);
    expect((await signIn(PASSWORD, ORIGIN, "1111")).status).toBe(401);
    expect((await signIn("wrong", ORIGIN, "0000")).status).toBe(401);
    const signedIn = await signIn(PASSWORD, ORIGIN, "0000");
    expect(signedIn.status).toBe(200);
    // Once signed in, the PIN alone confirms it is still the owner.
    const cookie = signedIn.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const unlock = (password: string) =>
      privatePost(
        new Request(`${ORIGIN}/api/private`, {
          method: "POST",
          headers: { origin: ORIGIN, cookie, "content-type": "application/json" },
          body: JSON.stringify({ action: "password", password }),
        }),
      );
    expect((await unlock(PASSWORD)).status).toBe(403);
    expect((await (await unlock("0000")).json()).unlocked).toBe(true);
    delete process.env.OWNER_PIN;
  });

  it("is off when unset", async () => {
    delete process.env.OWNER_PASSWORD;
    expect((await signIn(PASSWORD)).status).toBe(401);
    process.env.OWNER_PASSWORD = PASSWORD;
  });

  it("must be long in production", () => {
    expect(configProblems({ OWNER_PASSWORD: "short" })).toContain("OWNER_PASSWORD must be at least 8 characters");
    expect(configProblems({ OWNER_PIN: "12a4" })).toEqual(
      expect.arrayContaining(["OWNER_PIN must be 4 digits", "OWNER_PIN needs OWNER_PASSWORD"]),
    );
  });
});
