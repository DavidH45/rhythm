/// <reference lib="webworker" />
import { CacheFirst, NetworkOnly, Serwist, type PrecacheEntry, type SerwistGlobalConfig } from "serwist";

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}
declare const self: ServiceWorkerGlobalScope;

// Public assets only. Pages and API responses are never stored: they may hold
// personal data. Do not add @serwist/next's defaultCache, which caches both.
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ url, sameOrigin }) =>
        sameOrigin && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")),
      handler: new CacheFirst({ cacheName: "static-assets" }),
    },
    { matcher: ({ request }) => request.mode === "navigate", handler: new NetworkOnly() },
  ],
  fallbacks: {
    entries: [{ url: "/~offline", matcher: ({ request }) => request.destination === "document" }],
  },
});

// The text is fixed here: whatever the push carries, nothing private reaches the lock screen.
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("Rhythm", {
      body: "You have a routine reminder.",
      icon: "/icons/icon-192.png",
      tag: "rhythm-reminder",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (windows) => {
      // The app enforces sign-in itself.
      if (windows[0]) await windows[0].focus();
      else await self.clients.openWindow("/");
    }),
  );
});

serwist.addEventListeners();
