import "dotenv/config";

/** Tests wipe this database, so its name must say it is disposable. */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("Set TEST_DATABASE_URL to a disposable PostgreSQL database");
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("TEST_DATABASE_URL database name must end in _test");
  return url;
}
