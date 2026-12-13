"use client";

import { useEffect, useState } from "react";
import { removePush, savePush } from "@/app/waiter/actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function keyBytes(base64: string): Uint8Array<ArrayBuffer> {
  const padded = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(padded);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registration() {
  if (!KEY || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return null;
  return (await navigator.serviceWorker.getRegistration("/")) ?? null;
}

const toInput = (sub: PushSubscription) => sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };

/**
 * W-03: offers notifications on the waiter tablet, so alerts arrive with the app closed or the iPad locked.
 * Shown only where push works: a production build with the service worker, and on iPad only once the app is on the
 * Home Screen. Once allowed, it keeps this tablet's subscription tied to whoever is signed in.
 */
export function PushBanner() {
  const [state, setState] = useState<"hidden" | "ask" | "busy">("hidden");

  useEffect(() => {
    let live = true;
    (async () => {
      const reg = await registration();
      if (!reg || !live) return;
      if (Notification.permission === "granted") {
        const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }).catch(() => null));
        if (sub) await savePush(toInput(sub)); // ties it to whoever is signed in now
      } else if (Notification.permission === "default" && live) {
        setState("ask");
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  if (state === "hidden") return null;
  return (
    <button
      type="button"
      disabled={state === "busy"}
      onClick={async () => {
        setState("busy");
        const reg = await registration();
        const allowed = reg && (await Notification.requestPermission()) === "granted";
        const sub = allowed ? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }).catch(() => null) : null;
        if (sub) await savePush(toInput(sub));
        setState("hidden");
      }}
      className="flex min-h-14 w-full items-center justify-center gap-2 bg-gold-soft px-4 text-base font-semibold text-fg"
    >
      Turn on notifications, so alerts reach this iPad even when the app is closed.
    </button>
  );
}

/** Call before signing out: stops pushes to this tablet until someone signs in again. */
export async function stopPushForThisTablet() {
  const reg = await registration().catch(() => null);
  const sub = reg ? await reg.pushManager.getSubscription() : null;
  if (sub) await removePush({ endpoint: sub.endpoint }).catch(() => {});
}
