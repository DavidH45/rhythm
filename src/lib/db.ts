import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  if (!globalForDb.prisma) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL is not set");
    globalForDb.prisma = new PrismaClient({
      // The adapter sends and reads timestamps as UTC, so the session must be UTC
      // too or every instant is stored shifted by the server's offset.
      adapter: new PrismaPg({ connectionString, connectionTimeoutMillis: 3000, options: "-c timezone=UTC" }),
    });
  }
  return globalForDb.prisma;
}
