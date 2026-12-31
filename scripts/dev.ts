// `npm run dev`: local database, migrations, throwaway secrets, web app and
// reminder worker in one command. Anything set in .env is used instead.
import "dotenv/config";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";
import webPush from "web-push";
import { LOCAL_DEV, localDbUrl, startLocalDb } from "./local-db";

const PORT = 3000;
const SECRETS = ".dev/secrets.json";

/** Unset, empty or still the .env.example placeholder. */
const missing = (name: string) => /^$|^replace|example\./.test(process.env[name] ?? "");
const fill = (name: string, value: string) => {
  if (missing(name)) process.env[name] = value;
};

// A Windows terminal may spell the drive "c:", which makes the tools load modules twice.
process.chdir(realpathSync.native(process.cwd()));

mkdirSync(".dev", { recursive: true });
if (!existsSync(SECRETS)) {
  const keys = webPush.generateVAPIDKeys();
  writeFileSync(
    SECRETS,
    JSON.stringify({
      BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
      VAPID_PUBLIC_KEY: keys.publicKey,
      VAPID_PRIVATE_KEY: keys.privateKey,
    }),
  );
}
for (const [name, value] of Object.entries(JSON.parse(readFileSync(SECRETS, "utf8")))) fill(name, String(value));
fill("BETTER_AUTH_URL", `http://localhost:${PORT}`);
fill("PASSKEY_RP_ID", "localhost");
fill("VAPID_SUBJECT", "mailto:dev@rhythm.test");
// Local testing only: a phone on plain http cannot use passkeys.
fill("OWNER_PASSWORD", "david123");
fill("OWNER_PIN", "3105");
const lan = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((a) => a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."))
  .map((a) => `http://${a.address}:${PORT}`);
process.env.DEV_ORIGINS = [`http://127.0.0.1:${PORT}`, ...lan].join(",");

let stopDb = async () => {};
if (missing("DATABASE_URL")) {
  console.log("Starting the local database…");
  stopDb = await startLocalDb(LOCAL_DEV);
  process.env.DATABASE_URL = localDbUrl(LOCAL_DEV);
}

const prisma = (...args: string[]) =>
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", ...args], { stdio: "pipe" });
prisma("generate");
prisma("migrate", "deploy");

console.log(`\nOn this PC: http://localhost:${PORT}`);
if (lan.length) console.log(`On your phone (same Wi-Fi), one of: ${lan.join("  ")}`);
console.log("Sign in with OWNER_PASSWORD and OWNER_PIN from .env, or the local test values in scripts/dev.ts.\n");

const node = (...args: string[]) => spawn(process.execPath, args, { stdio: "inherit" });
const worker = node("--import", "tsx", "src/worker/main.ts");
// A fixed port: the allowed origins name it, so falling back to another would break sign-in.
const web = node("node_modules/next/dist/bin/next", "dev", "--webpack", "--port", String(PORT));

// Ctrl+C reaches the children too; wait for the web app, then tidy up.
process.on("SIGINT", () => {});
process.on("SIGTERM", () => web.kill());
web.on("exit", async (code) => {
  worker.kill();
  await stopDb();
  process.exit(code ?? 0);
});
