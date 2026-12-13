"use client";

import { useOffline } from "next/offline";
import { useEffect, useState } from "react";

/**
 * Shown when the connection drops. `online` is the live-updates channel. useOffline() is Next's own check, which
 * also holds any tap (server action) made while offline and resends it once the connection is back; the browser's
 * own flag covers a screen that was opened offline (from the service worker's copy) before any tap.
 */
export function ConnectionBanner({ online }: { online: boolean }) {
  const nextOffline = useOffline();
  const [browserOffline, setBrowserOffline] = useState(false);
  useEffect(() => {
    const update = () => setBrowserOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);

  const offline = nextOffline || browserOffline;
  if (online && !offline) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[60] flex items-center justify-center gap-2 bg-warn px-4 py-2 text-sm font-semibold text-black">
      <span className="h-2 w-2 animate-pulse rounded-full bg-black" />
      {offline ? "No connection. What you tap now will send as soon as it's back." : "Reconnecting… you can keep going, changes will catch up."}
    </div>
  );
}
