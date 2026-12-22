"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { IconArrowLeft, IconMinus, IconPlus } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/wordmark";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";

/*
 * Kiosk v2 (22 Dec), from the Celebr8Lyfe v2 frames (1080 × 1920). Sizes are the design's px divided by the kiosk's
 * rem (≈23.2px at 1080 × 1920), so the 27" screen and the 13" iPad (≈19px) both scale from the same numbers.
 */

type KioskButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "tint" | "utility"; wide?: boolean; block?: boolean };

const kioskVariants = {
  primary: "bg-gold text-black disabled:bg-[#1f1d19] disabled:text-subtle",
  tint: "bg-gold-soft text-gold disabled:bg-[#1f1d19] disabled:text-subtle",
  utility: "bg-overlay text-[#e8e4da] disabled:text-subtle",
};

/** The design's 90px button: primary gold, tint (gold text on a gold-tinted block) or utility (warm grey). */
export function KioskButton({ variant = "primary", wide, block, className, type = "button", ...props }: KioskButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex min-h-[3.88rem] shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-[0.69rem] text-[1.03rem] font-semibold transition-opacity active:opacity-75 disabled:cursor-not-allowed disabled:active:opacity-100",
        wide ? "px-[3.1rem]" : "px-[1.8rem]",
        block && "w-full",
        kioskVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

/** Logo only, as in the design: tapping it goes back to the kiosk home (the order is kept). */
export function KioskHeader({ onHome }: { onHome?: () => void }) {
  return (
    <header className="flex shrink-0 items-center border-b border-line px-[2.07rem] py-[1.3rem]">
      <Wordmark onClick={onHome} className="text-[1.19rem]" />
    </header>
  );
}

/**
 * One kiosk page: back button and serif title, the content (scrolls), and an optional bar pinned to the bottom.
 * `fill` gives the content the full height without scrolling, for pages that manage their own columns (the menu).
 */
export function KioskPage({
  title,
  sub,
  onBack,
  footer,
  fill,
  children,
}: {
  title: string;
  sub?: ReactNode;
  onBack?: () => void;
  footer?: ReactNode;
  fill?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div id="kiosk-scroll" className={cn("flex min-h-0 flex-1 flex-col px-[2.07rem] pb-[1.8rem] pt-[1.8rem]", fill ? "overflow-hidden" : "overflow-y-auto overscroll-contain no-scrollbar")}>
        <div className="mb-[1.42rem] shrink-0">
          <div className="flex items-center gap-[0.9rem]">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                aria-label="Back"
                className="flex size-[3.36rem] shrink-0 items-center justify-center rounded-[0.52rem] bg-overlay text-[#e8e4da] active:opacity-75"
              >
                <IconArrowLeft className="size-[1.2rem]" />
              </button>
            )}
            <h1 className="font-display text-[2.97rem] leading-[1.05] tracking-[-0.01em]">{title}</h1>
          </div>
          {sub && <p className="mt-[0.52rem] text-[1.08rem] text-muted">{sub}</p>}
        </div>
        {children}
      </div>
      {footer}
    </div>
  );
}

/** The bar pinned to the bottom of a page: a label and amount on the left, the actions on the right. */
export function BottomBar({ label, amount, lead, children }: { label?: ReactNode; amount?: number; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-[0.69rem] border-t border-line bg-[#0d0d0c] px-[2.07rem] pb-[1.55rem] pt-[1.03rem]">
      <div className="min-w-0 flex-1">
        {lead ?? (
          <>
            {label && <div className="text-[0.95rem] text-muted">{label}</div>}
            {amount !== undefined && <div className="tnum text-[1.94rem] font-bold leading-tight">{formatNaira(amount)}</div>}
          </>
        )}
      </div>
      {children}
    </div>
  );
}

/** Order bar for the home and menu pages: item count and total, Start over, Checkout. */
export function CartBar({ count, totalKobo, onStartOver, onCheckout }: { count: number; totalKobo: number; onStartOver: () => void; onCheckout: () => void }) {
  return (
    <BottomBar label={count ? `${count} ${count === 1 ? "item" : "items"}` : "Nothing added yet"} amount={totalKobo}>
      {count > 0 && (
        <KioskButton variant="utility" onClick={onStartOver}>
          Start over
        </KioskButton>
      )}
      <KioskButton wide disabled={count === 0} onClick={onCheckout}>
        Checkout
      </KioskButton>
    </BottomBar>
  );
}

/** 72px − / + buttons with the count between them. `compact` is a smaller size for menu cards, beside the price. */
export function KioskStepper({ value, onChange, min = 0, label, big, compact }: { value: number; onChange: (n: number) => void; min?: number; label: string; big?: boolean; compact?: boolean }) {
  const btn = cn(
    "flex shrink-0 items-center justify-center bg-overlay text-[#e8e4da] active:opacity-75 disabled:opacity-40",
    compact ? "size-[2.5rem] rounded-[0.43rem]" : "size-[3.1rem] rounded-[0.52rem]",
  );
  return (
    <div className={cn("flex shrink-0 items-center", compact ? "gap-[0.2rem]" : "gap-[0.35rem]")} role="group" aria-label={label}>
      <button type="button" className={btn} aria-label="Fewer" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        <IconMinus className={compact ? "size-[0.95rem]" : "size-[1.1rem]"} />
      </button>
      <span className={cn("tnum text-center font-bold", big ? "w-[1.9rem] text-[1.42rem]" : compact ? "w-[1.3rem] text-[1.1rem]" : "w-[1.4rem] text-[1.3rem]")}>{value}</span>
      <button type="button" className={btn} aria-label="More" disabled={value >= 50} onClick={() => onChange(Math.min(50, value + 1))}>
        <IconPlus className={compact ? "size-[0.95rem]" : "size-[1.1rem]"} />
      </button>
    </div>
  );
}

/** The design's dialog: bottom-aligned, within reach, over a dark veil. */
export function KioskDialog({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-[rgba(5,5,5,0.78)] px-[2.07rem] pb-[9rem]">
      <div role="dialog" aria-modal="true" aria-label={label} className="w-full max-w-[32.8rem] animate-rise rounded-[1.2rem] bg-surface p-[2.07rem]">
        {children}
      </div>
    </div>
  );
}

export function DialogTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-[0.35rem] font-display text-[2.6rem] leading-[1.1] tracking-[-0.01em]">{children}</h2>;
}

/** Coming soon / Sold out label at kiosk size. */
export function KioskPill({ children, gold }: { children: ReactNode; gold?: boolean }) {
  return (
    <span className={cn("inline-flex h-[1.81rem] shrink-0 items-center whitespace-nowrap rounded-full px-[0.6rem] text-[0.82rem] font-semibold", gold ? "bg-gold-soft text-gold" : "bg-[#1f1d19] text-[#b4aea2]")}>
      {children}
    </span>
  );
}
