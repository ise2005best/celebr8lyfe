import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
    // Offline: a tap (server action) or navigation made with no connection waits and resends once it's back,
    // instead of failing. useOffline() from next/offline reports the state for the banner.
    useOffline: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  // Values the browser needs for Supabase Realtime. Only the URL and the publishable key, which are public by design.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
    // Web push: the public half of the VAPID key pair (the private half stays on the server).
    NEXT_PUBLIC_VAPID_PUBLIC_KEY: process.env.VAPID_PUBLIC_KEY ?? "",
  },
  async headers() {
    return [
      // The service worker must never be cached, so a new version reaches every device on its next visit.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
