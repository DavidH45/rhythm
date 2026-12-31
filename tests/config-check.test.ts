import { describe, expect, it } from "vitest";
import { configProblems } from "@/lib/config-check";

const good = {
  POSTGRES_USER: "rhythm",
  POSTGRES_DB: "rhythm",
  POSTGRES_PASSWORD: "a".repeat(64),
  BETTER_AUTH_SECRET: "b".repeat(64),
  BETTER_AUTH_URL: "https://rhythm.tail.ts.net",
  PASSKEY_RP_ID: "rhythm.tail.ts.net",
  VAPID_PUBLIC_KEY: "c".repeat(87),
  VAPID_PRIVATE_KEY: "d".repeat(43),
  VAPID_SUBJECT: "mailto:owner@rhythm.test",
};

describe("production configuration", () => {
  it("accepts real settings and a local rehearsal", () => {
    expect(configProblems(good)).toEqual([]);
    expect(configProblems({ ...good, BETTER_AUTH_URL: "http://localhost:3000", PASSKEY_RP_ID: "localhost" })).toEqual([]);
  });

  it("names what is wrong without repeating values", () => {
    const bad = {
      ...good,
      POSTGRES_PASSWORD: "p@ss/word",
      BETTER_AUTH_SECRET: "replace-with-openssl-rand-hex-32",
      BETTER_AUTH_URL: "http://rhythm.tail.ts.net",
      PASSKEY_RP_ID: "other.example",
      VAPID_SUBJECT: "mailto:you@example.com",
      VAPID_PRIVATE_KEY: undefined,
    };
    const report = configProblems(bad).join("\n");
    for (const name of ["POSTGRES_PASSWORD", "BETTER_AUTH_SECRET", "BETTER_AUTH_URL", "PASSKEY_RP_ID", "VAPID_SUBJECT", "VAPID_PRIVATE_KEY"]) {
      expect(report).toContain(name);
    }
    for (const value of ["p@ss/word", "other.example", "you@example.com"]) expect(report).not.toContain(value);
  });
});
