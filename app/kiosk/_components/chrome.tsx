"use client";

import { Wordmark } from "@/components/ui/wordmark";
import { formatNaira } from "@/lib/money";

/** Back on the left, the wordmark beside it (tap: kiosk home, cart kept), the screen's title in the middle. */
export function KioskHeader({ title, onBack, onHome, onStartOver }: { title: string; onBack: () => void; onHome: () => void; onStartOver?: () => void }) {
  return (
    <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-4 border-b border-line px-6 py-4">
      <div className="flex items-center gap-5">
        <button type="button" onClick={onBack} className="flex h-14 items-center rounded-xl bg-raised px-6 text-lg font-medium active:opacity-75">
          Back
        </button>
        <Wordmark onClick={onHome} className="min-h-14 text-xl" />
      </div>
      <h1 className="truncate text-center text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex justify-end">
        {onStartOver && (
          <button type="button" onClick={onStartOver} className="h-14 rounded-xl px-5 text-lg text-muted active:opacity-75">
            Start over
          </button>
        )}
      </div>
    </header>
  );
}

/** Always-visible order bar: item count, running total, one tap to review. */
export function CartBar({ count, totalKobo, onOpen }: { count: number; totalKobo: number; onOpen: () => void }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 bg-linear-to-t from-bg via-bg/90 to-transparent px-8 pb-8 pt-12">
      <button
        type="button"
        onClick={onOpen}
        className="pointer-events-auto mx-auto flex min-h-[5rem] w-full animate-rise landscape:max-w-[48rem] items-center gap-5 rounded-xl bg-gold px-6 text-black shadow-2xl shadow-black/60 active:opacity-80"
      >
        <span className="tnum flex h-11 min-w-11 items-center justify-center rounded-lg bg-black px-3 text-xl font-semibold text-gold">{count}</span>
        <span className="flex-1 text-left text-2xl font-medium tracking-tight">Review order</span>
        <span className="tnum text-2xl font-semibold">{formatNaira(totalKobo)}</span>
      </button>
    </div>
  );
}
