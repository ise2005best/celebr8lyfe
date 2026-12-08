"use client";

import { cn } from "@/lib/cn";

type Props = { value: number; onChange: (next: number) => void; min?: number; max?: number; size?: "md" | "lg"; label?: string };

export function Stepper({ value, onChange, min = 0, max = 50, size = "md", label = "quantity" }: Props) {
  const btn = cn(
    "flex items-center justify-center rounded-xl bg-raised text-fg active:bg-overlay transition disabled:opacity-30",
    size === "lg" ? "h-14 w-14 text-2xl" : "h-11 w-11 text-xl",
  );
  return (
    <div className="inline-flex items-center gap-3" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="Less">
        −
      </button>
      <span className={cn("tnum min-w-[2ch] text-center font-semibold", size === "lg" ? "text-2xl" : "text-lg")}>{value}</span>
      <button type="button" className={btn} onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="More">
        +
      </button>
    </div>
  );
}
