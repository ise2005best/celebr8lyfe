"use client";

import { cn } from "@/lib/cn";

type Props = {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  /** Optional bottom-left key, e.g. "+" or "Clear". */
  extra?: { label: string; onPress: () => void };
  className?: string;
  keyClassName?: string;
};

/** Large on-screen number pad for PINs and phone numbers on touch screens. */
export function Keypad({ onDigit, onBackspace, extra, className, keyClassName }: Props) {
  const key = cn(
    "flex aspect-[1.6] items-center justify-center rounded-xl bg-raised text-2xl font-medium tnum text-fg active:bg-overlay transition select-none",
    keyClassName,
  );
  return (
    <div className={cn("grid grid-cols-3 gap-3", className)}>
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" className={key} onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      {extra ? (
        <button type="button" className={cn(key, "text-base text-muted")} onClick={extra.onPress}>
          {extra.label}
        </button>
      ) : (
        <span />
      )}
      <button type="button" className={key} onClick={() => onDigit("0")}>
        0
      </button>
      <button type="button" className={cn(key, "text-muted")} onClick={onBackspace} aria-label="Delete">
        <span className="text-base">Delete</span>
      </button>
    </div>
  );
}
