"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/errors";

const FAILED = "That didn't go through. Check the connection and try again.";

/**
 * Runs a server action with a pending state and a friendly error, then refreshes the screen's data. A tap that
 * throws (a dropped request, a server crash) shows the error instead of breaking the screen.
 *
 * `runFor(key, …)` also marks that one key busy until its action settles, so a screen with many cards (the bar and
 * kitchen board) locks only the card that was tapped, not every card while any tap is in flight.
 */
export function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set());

  const exec = <T,>(fn: () => Promise<ActionResult<T>>, after?: (data: T) => void, key?: string) => {
    if (key) setBusy((s) => new Set(s).add(key));
    start(async () => {
      setError(null);
      try {
        const res = await fn();
        if (res.ok) {
          after?.(res.data);
          router.refresh();
        } else setError(res.message);
      } catch (e) {
        console.error(e);
        setError(FAILED);
      } finally {
        if (key)
          setBusy((s) => {
            const next = new Set(s);
            next.delete(key);
            return next;
          });
      }
    });
  };

  const run = <T,>(fn: () => Promise<ActionResult<T>>, after?: (data: T) => void) => exec(fn, after);
  const runFor = <T,>(key: string, fn: () => Promise<ActionResult<T>>, after?: (data: T) => void) => exec(fn, after, key);
  const isBusy = (key: string) => busy.has(key);
  return { pending, error, setError, run, runFor, isBusy };
}
