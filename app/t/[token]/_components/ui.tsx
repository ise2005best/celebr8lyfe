"use client";

import { useEffect, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type ReactNode } from "react";
import { IconBack, IconMinus, IconPlus } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/wordmark";
import { cn } from "@/lib/cn";

// Building blocks for the table QR, from the v2 Figma (22 Dec, "Celebr8Lyfe v2 · Table QR"): phone frames 402 px wide,
// tablet frames 834 px wide (the `tab:` variant), where each page is a centred 640 px column. Sizes are the Figma's own
// px values. The page root sets data-v2, so the colour tokens (surface, raised, overlay, line, fg, muted, gold-soft)
// are the v2 ones.

/** Page padding: 16 px sides on a phone; on a tablet a centred 640 px column. Bottom room for the pills. */
export function Page({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("px-[16px] pb-[110px] pt-[20px] tab:mx-auto tab:max-w-[640px] tab:px-[28px] tab:pb-[130px] tab:pt-[32px]", className)}>{children}</div>;
}

type HeaderProps = {
  tableNumber: number | null;
  onHome?: () => void;
  onCallWaiter?: () => void;
  helpPending?: boolean;
};

/**
 * Every page's top bar: the No. 8 Reserve logo (back to the table's home) with the table number beside it, Call waiter
 * as a gold-tinted button, and a hairline under it. 69 px on a phone, 77 on a tablet. A code that matches no table
 * shows the logo only.
 */
export function TableHeader({ tableNumber, onHome, onCallWaiter, helpPending }: HeaderProps) {
  return (
    <header className="flex min-h-[69px] shrink-0 items-center gap-[12px] border-b border-line px-[16px] py-[14px] font-jakarta tab:min-h-[77px] tab:px-[28px] tab:py-[18px]">
      {/* The logo is 1.85em tall: 33 px on a phone, 38 on a tablet. */}
      <Wordmark onClick={onHome} className="relative text-[17.84px] after:absolute after:-inset-y-[4px] after:inset-x-0 tab:text-[20.54px]" />
      {tableNumber !== null && <p className="ml-[-2px] text-[15px] font-semibold leading-[21.75px] text-fg">Table {tableNumber}</p>}
      {onCallWaiter && (
        <Btn variant="tint" size="sm" onClick={onCallWaiter} disabled={helpPending} className="ml-auto disabled:opacity-100">
          {helpPending ? "Waiter is coming" : "Call waiter"}
        </Btn>
      )}
    </header>
  );
}

/** The 40 px back square with a chevron. */
export function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="flex size-[40px] shrink-0 items-center justify-center rounded-[12px] bg-overlay text-[#e8e4da] active:opacity-75">
      <IconBack className="size-[20px]" />
    </button>
  );
}

/** A page's title row: back square, the serif title (32 px, 40 on a tablet), an optional action, then a muted line. */
export function TitleRow({ title, onBack, action, sub }: { title: string; onBack?: () => void; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-[12px]">
        {onBack && <BackButton onClick={onBack} />}
        <h1 className="font-display text-[32px] leading-[1.05] tracking-[-0.01em] text-fg tab:text-[40px]">{title}</h1>
        {action && <div className="ml-auto shrink-0">{action}</div>}
      </div>
      {sub && <p className="pt-[6px] text-[14px] leading-[20.3px] text-muted">{sub}</p>}
    </div>
  );
}

type Variant = "primary" | "tint" | "secondary";

const VARIANTS: Record<Variant, string> = {
  // A main action that can't be used yet reads as the Figma's dim "Pay now".
  primary: "bg-gold text-[#0a0a0a] disabled:bg-[#1f1d19] disabled:text-subtle",
  tint: "bg-gold-soft text-gold disabled:opacity-50",
  secondary: "bg-overlay text-[#e8e4da] disabled:opacity-50",
};

const SIZES = { lg: "min-h-[52px] px-[18px]", md: "min-h-[48px] px-[18px]", sm: "h-[40px] px-[18px]", xs: "h-[38px] px-[20px]" } as const;

/**
 * v2 button: 12 px corners, 14 px semibold. primary is gold, tint is gold text on dark gold, secondary is grey.
 * lg 52 px, md 48, sm 40, xs 38 (each tap area at least 40 px).
 */
export function Btn({ variant = "primary", size = "lg", className, type = "button", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: keyof typeof SIZES }) {
  return (
    <button
      type={type}
      className={cn(
        "relative flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-[12px] font-jakarta text-[14px] font-semibold active:opacity-75 disabled:cursor-not-allowed disabled:active:opacity-100",
        size === "xs" && "after:absolute after:-inset-y-[1px] after:inset-x-0",
        VARIANTS[variant],
        SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

/** − n + with grey squares: 36 px on menu rows, 34 in Your order, 48 on the drink page. Tap areas at least 40 px. */
export function Stepper({
  value,
  onChange,
  min = 0,
  max = 50,
  size = 36,
  lessLabel,
  moreLabel,
  valueLabel,
  big,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  size?: 34 | 36 | 48;
  lessLabel: string;
  moreLabel: string;
  valueLabel?: string;
  /** A large count between the buttons, as the Summary's number of payers. */
  big?: boolean;
}) {
  const btn = cn(
    "relative flex items-center justify-center rounded-[12px] bg-overlay text-fg active:opacity-75 disabled:opacity-40",
    size === 48 ? "size-[48px]" : size === 36 ? "size-[36px] after:absolute after:-inset-[2px]" : "size-[34px] after:absolute after:-inset-[3px]",
  );
  return (
    <div className="flex shrink-0 items-center gap-[4px]">
      <button type="button" aria-label={lessLabel} className={btn} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
        <IconMinus className="size-[20px]" />
      </button>
      <span className={cn("text-center font-bold text-fg", big ? "w-[52px] text-[24px] leading-[34.8px]" : "text-[14px] leading-[20.3px]", !big && (size === 48 ? "w-[28px]" : size === 36 ? "w-[24px]" : "w-[22px]"))} aria-label={valueLabel}>
        {value}
      </span>
      <button type="button" aria-label={moreLabel} className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
        <IconPlus className="size-[20px]" />
      </button>
    </div>
  );
}

/** The v2 card: #141311 with a #2a2722 edge and 16 px corners. */
export function Card({ className, children, ...props }: { className?: string; children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("rounded-[16px] border border-line bg-surface", className)} {...props}>
      {children}
    </div>
  );
}

/** A label over a field, as the Figma: 12 px semibold muted. */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("block text-[12px] font-semibold leading-[17.4px] text-muted", className)}>{children}</span>;
}

/** A 48 px field. The text is 16 px (the Figma draws 15) so phones don't zoom in on focus. */
export function Field({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn("h-[48px] w-full rounded-[12px] border border-line bg-raised px-[14px] font-jakarta text-[16px] font-medium text-fg outline-none placeholder:text-faint focus:border-gold/60", className)}
    />
  );
}

/** Subtotal, fees and the total, as on the bill, Summary and receipt. */
export function Breakdown({ rows, total, totalLabel = "Total", totalSub = "incl. service fee and tax" }: { rows: [string, string][]; total: string; totalLabel?: string; totalSub?: string }) {
  return (
    <div className="flex flex-col gap-[7px] pt-[14px]">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between text-[14px] leading-[20.3px]">
          <span className="text-muted">{label}</span>
          <span className="text-fg">{value}</span>
        </div>
      ))}
      <div className="py-[4px]">
        <div className="h-px bg-line" />
      </div>
      <div className="flex items-start justify-between">
        <div className="pt-[11px]">
          <p className="text-[14px] font-bold leading-[20.3px] text-fg">{totalLabel}</p>
          <p className="text-[12px] leading-[17.4px] text-faint">{totalSub}</p>
        </div>
        <span className="text-[24px] font-bold leading-[34.8px] text-fg">{total}</span>
      </div>
    </div>
  );
}

export const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

type SheetProps = { open: boolean; onClose: () => void; label: string; children: ReactNode };

/** v2 bottom sheet: the page dimmed behind, 24 px top corners, a short handle. Tap outside or Escape to close. */
export function Sheet({ open, onClose, label, children }: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex animate-fade flex-col bg-[#050505bd]" role="dialog" aria-modal="true" aria-label={label}>
      {/* Tapping outside closes; screen readers use the sheet's own buttons or Escape. */}
      <button type="button" aria-hidden tabIndex={-1} className="absolute inset-0 cursor-default" onClick={onClose} />
      <div className="relative mx-auto mt-auto w-full max-w-[30rem] animate-rise rounded-t-[24px] bg-surface px-[20px] pb-[max(34px,env(safe-area-inset-bottom))] pt-[12px] font-jakarta tab:max-w-[834px] tab:px-[97px] tab:pb-[max(44px,env(safe-area-inset-bottom))]">
        <div className="mx-auto h-[4px] w-[44px] rounded-[9px] bg-[#3a3529]" />
        {children}
      </div>
    </div>
  );
}

type ConfirmAction = { label: string; variant: "primary" | "secondary"; onClick: () => void; disabled?: boolean };

/** The Figma's confirm sheet (call waiter, remove, start my own bill): serif title, a line of text, two stacked buttons. */
export function ConfirmSheet({ open, onClose, title, body, actions, error }: { open: boolean; onClose: () => void; title: string; body: ReactNode; actions: [ConfirmAction, ConfirmAction]; error?: string | null }) {
  return (
    <Sheet open={open} onClose={onClose} label={title}>
      <h2 className="pt-[20px] font-display text-[30px] leading-[1.2] tracking-[-0.01em] text-fg">{title}</h2>
      <p className="pt-[6px] text-[14px] leading-[20.3px] text-muted">{body}</p>
      {error && <p className="pt-[8px] text-[13px] leading-[18.85px] text-bad">{error}</p>}
      <div className="flex flex-col gap-[10px] pt-[22px]">
        {actions.map((a) => (
          <Btn key={a.label} variant={a.variant} onClick={a.onClick} disabled={a.disabled} className="w-full">
            {a.label}
          </Btn>
        ))}
      </div>
    </Sheet>
  );
}

/** A 72 px round badge with an icon, above the title on the waiting, receipt and turned-down pages. */
export function Badge({ tone, children }: { tone: "gold" | "ok" | "neutral"; children: ReactNode }) {
  return (
    <div className={cn("flex size-[72px] shrink-0 items-center justify-center rounded-full", tone === "gold" ? "bg-gold-soft text-gold" : tone === "ok" ? "bg-[#12291c] text-[#7fd3a0]" : "bg-overlay text-[#e8e4da]")}>
      {children}
    </div>
  );
}

/** A centred page: badge, serif title, a muted line, then the page's own content. `middle` centres it on the screen. */
export function Centered({ badge, title, sub, middle, children }: { badge?: ReactNode; title: string; sub: ReactNode; middle?: boolean; children?: ReactNode }) {
  return (
    <div className={cn("flex flex-col items-center px-[16px] pb-[110px] text-center tab:mx-auto tab:max-w-[640px] tab:px-[28px]", middle ? "min-h-[calc(100dvh-69px)] justify-center tab:min-h-[calc(100dvh-77px)]" : "pt-[44px] tab:pt-[64px]")}>
      {badge}
      <h1 className={cn("font-display text-[32px] leading-[1.15] tracking-[-0.01em] text-fg tab:text-[40px]", Boolean(badge) && "pt-[28px]")}>{title}</h1>
      <p className="max-w-[340px] pt-[8px] text-[14px] leading-[20.3px] text-muted tab:max-w-[480px]">{sub}</p>
      {children}
    </div>
  );
}
