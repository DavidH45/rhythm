import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  try {
    // Touches a migrated table, so an unmigrated database is not "ready".
    await getDb().ownerSettings.findFirst({ select: { userId: true } });
    return Response.json({ status: "ok" }, { headers });
  } catch {
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
