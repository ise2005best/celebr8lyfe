import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * v2 status pill (22 Dec): a rounded label with a dot, coloured by state only.
 * ok: open, ready, in stock · gold: being prepared, waiting for you · neutral: free, reserved, served ·
 * warn: low, bill requested, calling · bad: sold out, not sent, no connection.
 */
export type PillTone = "ok" | "gold" | "neutral" | "warn" | "bad";

const tones: Record<PillTone, string> = {
  ok: "bg-[#12291c] text-[#7fd3a0]",
  gold: "bg-[#252013] text-gold",
  neutral: "bg-[#1f1d19] text-[#b4aea2]",
  warn: "bg-[#2e2210] text-[#f2b65a]",
  bad: "bg-[#331613] text-[#f28b80]",
};

export function Pill({ tone = "neutral", dot = true, className, children }: { tone?: PillTone; dot?: boolean; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold", tones[tone], className)}>
      {dot && <i className="block size-1.5 shrink-0 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}
