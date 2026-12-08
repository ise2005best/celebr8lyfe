import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

// Button system: solid blocks, no outlines, no icons.
// primary  gold fill, black text: the one main action on a screen.
// tint     soft gold tint: other choices that lead somewhere.
// secondary neutral grey block: utility actions (add more, clear, pay at the bar).
type Variant = "primary" | "tint" | "secondary" | "ghost" | "danger" | "ok";
type Size = "sm" | "md" | "lg" | "xl";

const variants: Record<Variant, string> = {
  primary: "bg-gold text-black hover:brightness-110 disabled:bg-raised disabled:text-subtle disabled:hover:brightness-100",
  tint: "bg-gold-soft text-fg hover:bg-gold/20 disabled:bg-raised disabled:text-subtle",
  secondary: "bg-raised text-fg hover:bg-overlay disabled:text-subtle",
  ghost: "text-muted hover:text-fg disabled:text-subtle",
  danger: "bg-bad/15 text-bad hover:bg-bad/25 disabled:opacity-50",
  ok: "bg-ok text-black hover:brightness-110 disabled:bg-raised disabled:text-subtle",
};

// Every size meets the 44 px minimum tap target on phones; on the kiosk the rem scale makes them larger.
const sizes: Record<Size, string> = {
  sm: "min-h-11 px-4 text-sm gap-1.5 rounded-lg",
  md: "min-h-12 px-5 text-base gap-2 rounded-xl",
  lg: "min-h-14 px-6 text-lg gap-2.5 rounded-xl",
  xl: "min-h-[4.25rem] px-7 text-xl gap-3 rounded-xl",
};

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; block?: boolean };

export function Button({ variant = "primary", size = "md", block, className, type = "button", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        "inline-flex select-none items-center justify-center font-medium tracking-tight transition-[background-color,color,filter,opacity] duration-150 active:opacity-75 disabled:cursor-not-allowed disabled:active:opacity-100",
        variants[variant],
        sizes[size],
        block && "w-full",
        className,
      )}
      {...props}
    />
  );
}

type RowProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  label: ReactNode;
  sub?: ReactNode;
  /** Shown on the right, e.g. "Soon". */
  trailing?: ReactNode;
  /** The main action: gold fill. Otherwise a soft gold tint. */
  filled?: boolean;
  /** Not available yet: neutral grey, dimmed text. */
  muted?: boolean;
};

/** Full-width solid block: large label with a short hint below, left-aligned. */
export function RowButton({ label, sub, trailing, filled, muted, className, type = "button", ...props }: RowProps) {
  return (
    <button
      type={type}
      className={cn(
        "flex w-full select-none items-center gap-4 rounded-xl px-7 text-left transition-[background-color,filter,opacity] duration-150 active:opacity-75",
        filled ? "bg-gold text-black hover:brightness-110" : muted ? "bg-surface text-fg" : "bg-gold-soft text-fg hover:bg-gold/20",
        className,
      )}
      {...props}
    >
      <span className="min-w-0 flex-1">
        <span className={cn("block font-semibold leading-tight tracking-tight", muted && "text-muted")}>{label}</span>
        {sub && <span className={cn("mt-1.5 block text-[0.72em] font-normal leading-snug", filled ? "text-black/65" : "text-muted")}>{sub}</span>}
      </span>
      {trailing}
    </button>
  );
}
