import "dotenv/config";
import { existsSync } from "node:fs";
import { getDb } from "../src/lib/db";
import { issueEnrollmentCode, OwnerExistsError } from "../src/lib/enrollment";
import { LOCAL_DEV, localDbUrl } from "./local-db";

// Without .env, use the database `npm run dev` made (it must be running).
if (!process.env.DATABASE_URL && existsSync(LOCAL_DEV.dir)) process.env.DATABASE_URL = localDbUrl(LOCAL_DEV);

const recover = process.argv.includes("--recover");
const db = getDb();

try {
  const { code, expiresAt } = await issueEnrollmentCode(db, { recover });
  if (recover) console.log("All passkeys and sessions were removed. Tracking data was kept.");
  console.log(`\nEnrollment code: ${code}`);
  console.log(`Single use, expires ${expiresAt.toISOString()}. Enter it at /enroll on your app's address.\n`);
} catch (error) {
  if (error instanceof OwnerExistsError) {
    console.error("An owner is already enrolled. Lost your device? Run: npm run owner:setup -- --recover");
  } else {
    console.error("Could not issue a code. Check DATABASE_URL and that migrations have run.");
  }
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
