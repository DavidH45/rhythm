// Server only, and also loaded by the worker: no Next.js imports.
import webpush from "web-push";
import { getDb } from "@/lib/db";
import type { PushSubscribe } from "@/lib/tracking/schemas";
import type { PushSubscription } from "@/generated/prisma/client";

export type PushTarget = Pick<PushSubscription, "endpoint" | "p256dh" | "auth">;
/** "gone": the subscription no longer exists and should be deleted. */
export type PushResult = "sent" | "gone" | "failed";
export type PushTransport = (target: PushTarget, topic?: string) => Promise<PushResult>;

/** Null when push is not configured. */
export function getVapid() {
  const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey, VAPID_SUBJECT: subject } = process.env;
  if (!publicKey || !privateKey || !subject || !/^(mailto:|https:)/.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

/** Never log the error: it quotes the subscription endpoint. */
export const webPushTransport: PushTransport = async ({ endpoint, p256dh, auth }, topic) => {
  const vapidDetails = getVapid();
  if (!vapidDetails) return "failed";
  try {
    // Generic by design; the service worker ignores it and shows fixed text.
    await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify({ type: "reminder" }), {
      vapidDetails,
      TTL: 6 * 60 * 60,
      timeout: 10_000,
      topic,
    });
    return "sent";
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    return status === 404 || status === 410 ? "gone" : "failed";
  }
};

export async function subscribe({ endpoint, keys }: PushSubscribe): Promise<void> {
  await getDb().pushSubscription.upsert({ where: { endpoint }, create: { endpoint, ...keys }, update: keys });
}

export async function unsubscribe(endpoint: string): Promise<void> {
  await getDb().pushSubscription.deleteMany({ where: { endpoint } });
}

export async function sendTest(transport: PushTransport = webPushTransport) {
  let sent = 0;
  let failed = 0;
  for (const target of await getDb().pushSubscription.findMany()) {
    const result = await transport(target);
    if (result === "sent") sent++;
    else failed++;
    if (result === "gone") await unsubscribe(target.endpoint);
  }
  return { sent, failed };
}
