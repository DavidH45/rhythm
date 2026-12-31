import { testDatabaseUrl } from "./database-url";

process.env.DATABASE_URL = testDatabaseUrl();
process.env.BETTER_AUTH_URL = "http://localhost:3000";
process.env.BETTER_AUTH_SECRET = "synthetic-test-secret-not-used-anywhere-else";
process.env.PASSKEY_RP_ID = "localhost";
