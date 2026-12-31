// The only route that accepts a token instead of a session. No cookies are read,
// so there is nothing for another site to ride on.
import { AccessError, errorResponse, json, readBody } from "@/lib/server/access";
import { findToken, logWithToken } from "@/lib/server/automation";
import { allow } from "@/lib/server/rate-limit";
import { shortcutLog } from "@/lib/tracking/schemas";

export const dynamic = "force-dynamic";

const TOTAL_PER_MINUTE = 120;
const MAX_BODY = 2000;

export async function POST(request: Request): Promise<Response> {
  try {
    if (!allow("shortcuts", TOTAL_PER_MINUTE)) throw new AccessError(429, "Too many requests");
    // TLS ends at the proxy, which reports the original scheme.
    const secure = process.env.BETTER_AUTH_URL?.startsWith("https:");
    if (secure && request.headers.get("x-forwarded-proto")?.split(",")[0] === "http") {
      throw new AccessError(403, "Use HTTPS");
    }
    const bearer = request.headers.get("authorization")?.match(/^Bearer (\S{1,200})$/)?.[1];
    if (!bearer) throw new AccessError(401, "Invalid token");
    const token = await findToken(bearer);
    const text = await request.text();
    if (text.length > MAX_BODY) throw new AccessError(413, "Request too large");
    const input = await readBody(new Request(request.url, { method: "POST", body: text }), shortcutLog);
    const { created } = await logWithToken(token, input);
    return json({ status: created ? "logged" : "already logged" }, created ? 201 : 200);
  } catch (error) {
    return errorResponse(error);
  }
}
