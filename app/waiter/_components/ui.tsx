"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { IconBack } from "@/components/ui/icons";
import { Pill, type PillTone } from "@/components/ui/pill";
import type { FloorLine, FloorTab } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

// Building blocks of the waiter tablet's v2 pages (Figma "Celebr8Lyfe v2 · Waiter tablet", 22 Dec).

/** A page header: the 44 px back square, the serif title with a line under it, and an action on the right. */
export function PageHeader({ title, sub, onBack, action }: { title: ReactNode; sub?: ReactNode; onBack?: () => void; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-3.5">
      {onBack && (
        <button type="button" onClick={onBack} aria-label="Back" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-overlay text-fg active:opacity-75">
          <IconBack className="size-5" />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="font-display text-[32px] leading-[1.05] tracking-[-0.01em]">{title}</h1>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** A v2 card: #141311 with a #2a2722 edge and 16 px corners. */
export function Card({ className, children, ...props }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface", className)} {...props}>
      {children}
    </section>
  );
}

/** A choice chip: soft gold when chosen, warm grey otherwise. */
export function Choice({ on, className, ...props }: { on: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={on}
      className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm active:opacity-75", on ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]", className)}
      {...props}
    />
  );
}

/** The 13 px label above a field. */
export function Label({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn("text-[13px] font-semibold text-[#a39e93]", className)}>{children}</p>;
}

export const fieldClass = "w-full rounded-xl border border-line bg-raised px-3.5 text-[15px] font-medium text-fg outline-none placeholder:text-[#a39e93] focus:border-gold/60";

/** "Table's bill", or "Ada's bill" for a guest's own tab. */
export const tabLabel = (tab: FloorTab) => (tab.type === "shared" ? "Table's bill" : `${tab.guests[0] ?? "Guest"}'s bill`);

/** A bill line's state, as the v2 pill names it. */
export function lineState(line: FloorLine, awaiting: boolean): { label: string; tone: PillTone } {
  if (line.status === "voided") return { label: "Voided", tone: "bad" };
  if (line.status === "removed") return { label: "Removed", tone: "neutral" };
  if (awaiting) return { label: "Waiting for you", tone: "gold" };
  if (line.voidPending) return { label: "Void requested", tone: "warn" };
  if (line.status === "preparing") return { label: "Being prepared", tone: "gold" };
  if (line.status === "ready") return { label: "Ready", tone: "ok" };
  if (line.status === "served" || line.status === "collected") return { label: "Served", tone: "neutral" };
  return { label: line.station === "bar" ? "Sent to the bar" : "Sent to the kitchen", tone: "neutral" };
}

export function StatePill({ label, tone }: { label: string; tone: PillTone }) {
  return (
    <Pill tone={tone} className="h-[26px] text-[13px]">
      {label}
    </Pill>
  );
}

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

/** Subtotal, service fee, consumption tax, then the total: the bill breakdown on every table page. */
export function Breakdown({ tab, totalLabel = "Total", big = true }: { tab: FloorTab; totalLabel?: string; big?: boolean }) {
  return (
    <div className="tnum flex flex-col gap-[7px] text-sm">
      <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
      <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
      <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
      <div className="my-1 border-t border-line" />
      <div className="flex items-center justify-between font-bold">
        <span>{totalLabel}</span>
        <span className={big ? "text-[22px]" : "text-lg"}>{formatNaira(tab.totalKobo)}</span>
      </div>
    </div>
  );
}

export function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-4">
      <span className={strong ? "font-bold" : "text-muted"}>{label}</span>
      <span className={strong ? "font-bold" : ""}>{value}</span>
    </div>
  );
}

/** The two-button footer of a v2 dialog or card: a grey one and the gold main action. */
export function Actions({ cols = "grid-cols-[2fr_3fr]", children }: { cols?: string; children: ReactNode }) {
  return <div className={cn("grid gap-2.5", cols)}>{children}</div>;
}

/** primary: gold; tint: gold text on the soft gold; danger: red, for declining; otherwise the neutral utility block. */
export function ActionButton({ primary, tint, danger, className, ...props }: { primary?: boolean; tint?: boolean; danger?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(
        "min-h-[52px] rounded-xl px-[18px] text-sm font-semibold active:opacity-75 disabled:cursor-not-allowed",
        primary
          ? "bg-gold text-black disabled:bg-[#1f1d19] disabled:text-[#6e695f]"
          : tint
            ? "bg-gold-soft text-gold disabled:opacity-50"
            : danger
              ? "bg-[#331613] text-[#f28b80] disabled:opacity-50"
              : "bg-overlay text-[#e8e4da] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-[#331613] px-3 py-2 text-sm text-[#f28b80]">{children}</p>;
}
