"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ActionResult } from "@/lib/errors";

/** Runs a server action with a pending state and a friendly error, then refreshes the screen's data. */
export function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = <T,>(fn: () => Promise<ActionResult<T>>, after?: (data: T) => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.ok) {
        after?.(res.data);
        router.refresh();
      } else setError(res.message);
    });
  return { pending, error, setError, run };
}
