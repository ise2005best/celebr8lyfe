"use client";

import { cn } from "@/lib/cn";

/**
 * The No. 8 Reserve logo (gold infinity 8 over "RESERVE"), a vector traced from the client's artwork. It is
 * 1.85 times the font size tall, so callers size it with a text size as they did the old text wordmark. In a header
 * it's a button back to that screen's home (kiosk home, table home, floor).
 */
export function Wordmark({ onClick, className }: { onClick?: () => void; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- a static SVG; next/image adds nothing for it
  const logo = <img src="/brand/no8-reserve.svg" alt={onClick ? "" : "No. 8 Reserve"} width={302} height={167} draggable={false} className="block h-[1.85em] w-auto max-w-none select-none" />;
  const base = "inline-block shrink-0 leading-none";
  if (!onClick) return <span className={cn(base, className)}>{logo}</span>;
  return (
    <button type="button" onClick={onClick} aria-label="No. 8 Reserve, back to the start" className={cn(base, "active:opacity-75", className)}>
      {logo}
    </button>
  );
}
