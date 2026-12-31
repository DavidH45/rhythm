import { execFileSync } from "node:child_process";
import { Client } from "pg";
import "dotenv/config";
import { LOCAL_TEST, localDbUrl, startLocalDb } from "../scripts/local-db";
import { testDatabaseUrl } from "./database-url";

/** Empty the test database, then apply the real migrations from scratch. */
export default async function setup() {
  // No database configured: run one from node_modules for the length of the tests.
  let stop: (() => Promise<void>) | undefined;
  if (!process.env.TEST_DATABASE_URL) {
    stop = await startLocalDb(LOCAL_TEST);
    process.env.TEST_DATABASE_URL = localDbUrl(LOCAL_TEST);
  }
  const url = testDatabaseUrl();
  const client = new Client({ connectionString: url });
  await client.connect();
  await client.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  // A non-UTC server default, so a timezone slip in the app's connection shows up.
  const name = new URL(url).pathname.slice(1).replaceAll('"', '""');
  await client.query(`ALTER DATABASE "${name}" SET timezone TO 'America/New_York'`);
  await client.end();
  execFileSync(process.execPath, ["node_modules/prisma/build/index.js", "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
  return stop;
}
