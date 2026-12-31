import type { NextConfig } from "next";
import withSerwistInit from "@serwist/next";
import { randomUUID } from "node:crypto";

// `next typegen` loads this file in dev mode; dev itself runs with --webpack.
process.env.SERWIST_SUPPRESS_TURBOPACK_WARNING = "1";

const revision = randomUUID();

const withSerwist = withSerwistInit({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  disable: process.env.NODE_ENV === "development",
  register: true,
  reloadOnOnline: false,
  // Never cache pages reached by navigation: they may hold personal data.
  cacheOnNavigation: false,
  additionalPrecacheEntries: [{ url: "/~offline", revision }],
});

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Lets a phone on the local network load the dev server (see scripts/dev.ts).
  allowedDevOrigins: process.env.DEV_ORIGINS?.split(",").map((origin) => new URL(origin).hostname),
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
      {
        source: "/sw.js",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
    ];
  },
};

export default withSerwist(nextConfig);
