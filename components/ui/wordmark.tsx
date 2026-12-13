"use client";

import { cn } from "@/lib/cn";

/** The Celebr8Lyfe wordmark. In a header it's a button back to that screen's home (kiosk home, table home, floor). */
export function Wordmark({ onClick, className }: { onClick?: () => void; className?: string }) {
  const text = (
    <>
      Celebr8<span className="text-gold">Lyfe</span>
    </>
  );
  if (!onClick) return <span className={cn("font-bold tracking-tight", className)}>{text}</span>;
  return (
    <button type="button" onClick={onClick} aria-label="Celebr8Lyfe, back to the start" className={cn("min-h-11 shrink-0 font-bold tracking-tight active:opacity-75", className)}>
      {text}
    </button>
  );
}
