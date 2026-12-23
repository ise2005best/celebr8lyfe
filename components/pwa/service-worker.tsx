"use client";

import { useEffect } from "react";

/**
 * Registers the service worker (public/sw.js) in production builds, and asks it to resend held taps when this
 * page loads or the connection returns. In development it's off, so code changes always show straight away.
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});
    const flush = () => navigator.serviceWorker.controller?.postMessage({ type: "flush" });
    flush();
    window.addEventListener("online", flush);
    const timer = setInterval(() => navigator.onLine && flush(), 15_000);
    return () => {
      window.removeEventListener("online", flush);
      clearInterval(timer);
    };
  }, []);
  return null;
}
