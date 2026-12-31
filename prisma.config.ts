import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Empty is fine for `prisma generate`; migrate commands require DATABASE_URL.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
