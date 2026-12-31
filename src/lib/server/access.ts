// Server only. Every data path (route handler, page, action, job) goes through here.
import { headers as nextHeaders } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { OWNER_ID } from "@/lib/enrollment";
import { appOrigins } from "@/lib/origins";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";

export type OwnerSession = NonNullable<Awaited<ReturnType<ReturnType<typeof getAuth>["api"]["getSession"]>>>;

export class AccessError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429,
    message: string,
    /** Extra fields for the error body. Never put content the caller cannot see here. */
    readonly data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

export async function getOwnerSession(headers: Headers): Promise<OwnerSession | null> {
  const session = await getAuth().api.getSession({ headers });
  return session?.user.id === OWNER_ID ? session : null;
}

/** For server components: redirect to sign-in when signed out. */
export async function requireOwnerPage(): Promise<OwnerSession> {
  const session = await getOwnerSession(await nextHeaders());
  if (!session) redirect("/sign-in");
  return session;
}

/** True only while this session's passkey reauthentication (lib/server/private.ts) is unexpired. */
export async function hasPrivateAccess(session: OwnerSession): Promise<boolean> {
  const count = await getDb().session.count({
    where: { id: session.session.id, privateUntil: { gt: new Date() } },
  });
  return count === 1;
}

export async function requirePrivateAccess(session: OwnerSession): Promise<void> {
  if (!(await hasPrivateAccess(session))) throw new AccessError(403, "Private access is locked");
}

/** Prisma filter for activities visible to this request. A private category hides all its activities. */
export function visibleActivityWhere(includePrivate: boolean): Prisma.ActivityWhereInput {
  return includePrivate ? {} : { isPrivate: false, category: { isPrivate: false } };
}

export type Access = {
  /** May read and change private content. */
  includePrivate: boolean;
  /** May count private content in general (cross-activity) statistics. */
  includePrivateInStats: boolean;
  discreetMode: boolean;
  timeZone: string;
};

/** Read once per request and pass to every data function. */
export async function getAccess(session: OwnerSession): Promise<Access> {
  const [includePrivate, settings] = await Promise.all([
    hasPrivateAccess(session),
    getDb().ownerSettings.findUnique({ where: { userId: OWNER_ID } }),
  ]);
  return {
    includePrivate,
    includePrivateInStats: includePrivate && !settings?.excludePrivateFromStats,
    discreetMode: settings?.discreetMode ?? false,
    timeZone: settings?.timeZone ?? "UTC",
  };
}

const NO_STORE = { "Cache-Control": "private, no-store", Vary: "Cookie" };

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE });
}

/** Parse a JSON body, rejecting anything the schema does not describe. */
export async function readBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (parsed.success) return parsed.data;
  const field = parsed.error.issues[0]?.path.join(".");
  throw new AccessError(400, field ? `Invalid ${field}` : "Invalid request");
}

/** A path id. Malformed and unknown ids answer alike. */
export async function paramId(context: { params: Promise<{ id: string }> }): Promise<string> {
  const { id } = await context.params;
  if (!z.uuid().safeParse(id).success) throw new AccessError(404, "Not found");
  return id;
}

/** Logs the error's name only: messages can quote data. */
export function errorResponse(error: unknown): Response {
  if (error instanceof AccessError) return json({ ...error.data, error: error.message }, error.status);
  console.error("Request failed:", error instanceof Error ? error.name : "unknown");
  return json({ error: "Something went wrong" }, 500);
}

/** Wrap a route handler: requires the owner and blocks cross-origin writes. */
export function withOwner<C = unknown>(handler: (request: Request, session: OwnerSession, context: C) => Promise<Response>) {
  return async (request: Request, context?: unknown): Promise<Response> => {
    try {
      if (!["GET", "HEAD"].includes(request.method)) {
        if (!appOrigins().includes(request.headers.get("origin") ?? "")) {
          throw new AccessError(403, "Cross-origin request rejected");
        }
      }
      const session = await getOwnerSession(request.headers);
      if (!session) throw new AccessError(401, "Sign in required");
      const response = await handler(request, session, context as C);
      for (const [key, value] of Object.entries(NO_STORE)) response.headers.set(key, value);
      return response;
    } catch (error) {
      return errorResponse(error);
    }
  };
}
