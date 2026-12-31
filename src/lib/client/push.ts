"use client";

import { api } from "@/lib/client/api";

export const pushSupported = () =>
  typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function registration() {
  const found = await navigator.serviceWorker.getRegistration();
  if (!found) throw new Error("Notifications need the installed app (no service worker here)");
  return navigator.serviceWorker.ready;
}

export async function currentSubscription() {
  if (!pushSupported()) return null;
  const found = await navigator.serviceWorker.getRegistration();
  return (await found?.pushManager.getSubscription()) ?? null;
}

const save = (subscription: PushSubscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return api("/api/push", "POST", { endpoint, keys: { p256dh: keys?.p256dh, auth: keys?.auth } });
};

/** Call straight from a tap: iOS only asks for permission then. */
export async function enablePush(publicKey: string) {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notifications are blocked. Allow them for Rhythm in iPhone Settings, then try again.");
  }
  const { pushManager } = await registration();
  // A leftover subscription may belong to an older key.
  await (await pushManager.getSubscription())?.unsubscribe();
  await save(await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
}

/** Re-sends this device's subscription, in case the server lost it. */
export async function refreshPush() {
  const subscription = await currentSubscription();
  if (subscription && Notification.permission === "granted") await save(subscription);
  return !!subscription && Notification.permission === "granted";
}

export async function disablePush() {
  const subscription = await currentSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await api("/api/push", "DELETE", { endpoint });
}
