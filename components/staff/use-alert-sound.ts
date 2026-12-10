"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// A short chime (and a buzz where the device supports it) when something new arrives. Browsers only allow sound
// after a tap, so the sign-in keypad and every tap on the screen unlock it. A screen that stays signed in (the bar
// and kitchen keep their sign-in for 30 days) opens without that tap, so <SoundBanner> asks for one.

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function unlockSound() {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      ctx = new AudioContext();
      ctx.addEventListener("statechange", notify);
    }
    if (ctx.state !== "running") void ctx.resume().then(notify, notify);
    notify();
  } catch {
    // No audio on this device; alerts still show on screen.
  }
}

/** Whether chimes can play right now. True on the server and in the first render, so the banner never flashes. */
export function useSoundOn() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => ctx?.state === "running",
    () => true,
  );
}

/** "alert": two high notes, for things a waiter must act on. "ticket": three rising notes, for a new ticket or update. */
export function chime(kind: "alert" | "ticket" = "alert") {
  if (!ctx || ctx.state !== "running") return;
  const notes = kind === "alert" ? [880, 1175] : [660, 880, 1320];
  const now = ctx.currentTime;
  notes.forEach((freq, i) => {
    const osc = ctx!.createOscillator();
    const gain = ctx!.createGain();
    osc.type = "sine";
    osc.frequency.value = freq;
    const t = now + i * 0.16;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    osc.connect(gain).connect(ctx!.destination);
    osc.start(t);
    osc.stop(t + 0.34);
  });
  navigator.vibrate?.(kind === "alert" ? [120, 80, 120] : 80);
}

/**
 * Chimes when ids appear that weren't there before (not on first load). With `repeatMs`, chimes again while
 * any id is still waiting, so an unacknowledged alert keeps asking for attention.
 */
export function useChimeOnNew(ids: string[], kind: "alert" | "ticket", repeatMs?: number) {
  const seen = useRef<Set<string> | null>(null);
  const key = ids.join(",");

  useEffect(() => {
    unlockSound(); // some browsers allow sound straight away on a site the device already uses
    const onTap = () => unlockSound();
    window.addEventListener("pointerdown", onTap, { passive: true });
    return () => window.removeEventListener("pointerdown", onTap);
  }, []);

  useEffect(() => {
    const current = key ? key.split(",") : [];
    if (seen.current && current.some((id) => !seen.current!.has(id))) chime(kind);
    seen.current = new Set(current);
  }, [key, kind]);

  useEffect(() => {
    if (!repeatMs || !key) return;
    const timer = setInterval(() => chime(kind), repeatMs);
    return () => clearInterval(timer);
  }, [key, kind, repeatMs]);
}

/**
 * The current time, ticking once a second (or slower), for timers like "4 min". It is 0 until the first tick
 * on the device, so the server render and the first client render match; show nothing for 0.
 */
export function useNow(everyMs = 1000) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, everyMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [everyMs]);
  return now;
}
