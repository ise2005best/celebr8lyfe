"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/**
 * Shown by a screen's error.tsx when rendering fails: a calm message and Try again, which refetches the screen's data
 * and renders it again. Taps that fail are handled where they happen (`useRun`); this is the last resort.
 */
export function ErrorScreen({ error, retry, hint }: { error: unknown; retry: () => void; hint: string }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 bg-bg px-6 text-center text-fg">
      <h1 className="font-display text-[32px] leading-tight">Something went wrong</h1>
      <p className="max-w-sm text-base text-muted">{hint}</p>
      <Button size="lg" className="min-w-48 font-semibold" onClick={() => retry()}>
        Try again
      </Button>
    </main>
  );
}
