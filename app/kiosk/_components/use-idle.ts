"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Tracks inactivity. Returns seconds left once inside the warning window (else null) and calls onIdle at the end.
 * Any touch, key or scroll resets it.
 */
export function useIdle({ timeoutMs, warnMs, enabled, onIdle }: { timeoutMs: number; warnMs: number; enabled: boolean; onIdle: () => void }) {
  const last = useRef(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const idleRef = useRef(onIdle);
  useEffect(() => {
    idleRef.current = onIdle;
  }, [onIdle]);

  useEffect(() => {
    last.current = Date.now();
    if (!enabled) return;
    const bump = () => {
      last.current = Date.now();
      setSecondsLeft(null);
    };
    const events = ["pointerdown", "keydown", "wheel", "touchmove"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const tick = setInterval(() => {
      const idle = Date.now() - last.current;
      if (idle >= timeoutMs) {
        last.current = Date.now();
        setSecondsLeft(null);
        idleRef.current();
      } else if (idle >= timeoutMs - warnMs) {
        setSecondsLeft(Math.ceil((timeoutMs - idle) / 1000));
      }
    }, 500);
    return () => {
      clearInterval(tick);
      events.forEach((e) => window.removeEventListener(e, bump));
      setSecondsLeft(null);
    };
  }, [enabled, timeoutMs, warnMs]);

  return enabled ? secondsLeft : null;
}
