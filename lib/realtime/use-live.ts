"use client";

import { createClient, type RealtimeChannel, type SupabaseClient } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

let client: SupabaseClient | null = null;

function realtimeClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  if (!client) {
    client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  return client;
}

// One channel per topic, shared by every component that listens to it (supabase-js reuses channels by topic,
// so each listener must not open and close its own). Channels close a moment after their last listener leaves.
type Listener = { onPing: () => void; onStatus: (up: boolean) => void };
type Shared = { channel: RealtimeChannel; listeners: Set<Listener>; up: boolean; closeTimer: ReturnType<typeof setTimeout> | null };
const shared = new Map<string, Shared>();

function listen(supabase: SupabaseClient, topic: string, listener: Listener): () => void {
  let entry = shared.get(topic);
  if (!entry) {
    const created: Shared = { channel: supabase.channel(topic, { config: { broadcast: { self: false } } }), listeners: new Set(), up: false, closeTimer: null };
    created.channel
      .on("broadcast", { event: "changed" }, () => created.listeners.forEach((l) => l.onPing()))
      .subscribe((status) => {
        created.up = status === "SUBSCRIBED";
        created.listeners.forEach((l) => l.onStatus(created.up));
      });
    shared.set(topic, created);
    entry = created;
  }
  if (entry.closeTimer) {
    clearTimeout(entry.closeTimer);
    entry.closeTimer = null;
  }
  entry.listeners.add(listener);
  listener.onStatus(entry.up);
  const current = entry;
  return () => {
    current.listeners.delete(listener);
    if (current.listeners.size === 0) {
      current.closeTimer = setTimeout(() => {
        if (current.listeners.size === 0 && shared.get(topic) === current) {
          shared.delete(topic);
          supabase.removeChannel(current.channel);
        }
      }, 1000);
    }
  };
}

type Options = {
  /** Called (debounced) when anything on the topics changes. Defaults to refreshing the route's server data. */
  onChange?: () => void;
  /** Safety-net refetch even without pings, in ms. */
  pollMs?: number;
  enabled?: boolean;
};

/**
 * Listens for "changed" pings on Supabase Realtime Broadcast topics (floor, station:bar, tab:<id>, order:<id>…)
 * and refetches from the server. Also refetches after a reconnect, when the screen wakes up, and on a slow timer,
 * so a screen never trusts stale local state. Returns whether the live connection is healthy.
 */
export function useLive(topics: string[], { onChange, pollMs = 20_000, enabled = true }: Options = {}) {
  const router = useRouter();
  const [online, setOnline] = useState(true);
  const handler = useRef<() => void>(() => router.refresh());
  useEffect(() => {
    handler.current = onChange ?? (() => router.refresh());
  }, [onChange, router]);
  const key = topics.join("|");

  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => handler.current(), 200);
    };

    // Report "offline" only after a few seconds down, so connecting and brief blips don't flash a banner.
    const health = new Map<string, boolean>();
    let downTimer: ReturnType<typeof setTimeout> | null = null;
    const updateHealth = () => {
      const up = navigator.onLine && [...health.values()].every(Boolean);
      if (up) {
        if (downTimer) clearTimeout(downTimer);
        downTimer = null;
        setOnline(true);
      } else if (!downTimer) {
        downTimer = setTimeout(() => setOnline(false), navigator.onLine ? 4000 : 1500);
      }
    };

    const supabase = realtimeClient();
    const stops = supabase
      ? key
          .split("|")
          .filter(Boolean)
          .map((topic) => {
            let wasDown = false;
            health.set(topic, false);
            return listen(supabase, topic, {
              onPing: trigger,
              onStatus: (up) => {
                health.set(topic, up);
                updateHealth();
                if (up && wasDown) trigger(); // caught up after a drop
                if (!up) wasDown = true;
                else wasDown = false;
              },
            });
          })
      : [];
    if (!supabase) updateHealth();

    const onWake = () => {
      if (document.visibilityState === "visible") trigger();
    };
    const onNet = () => {
      updateHealth();
      if (navigator.onLine) trigger();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("online", onNet);
    window.addEventListener("offline", onNet);
    const poll = setInterval(trigger, pollMs);

    return () => {
      if (timer) clearTimeout(timer);
      if (downTimer) clearTimeout(downTimer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("online", onNet);
      window.removeEventListener("offline", onNet);
      stops.forEach((stop) => stop());
    };
  }, [key, pollMs, enabled]);

  return { online };
}
