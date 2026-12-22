"use client";

import { since, timeOf } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import type { UnpaidKioskOrder } from "@/lib/data/staff";
import { Pill, type PillTone } from "@/components/ui/pill";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { PageHeader } from "./ui";

const STATE: Record<UnpaidKioskOrder["state"], { label: string; tone: PillTone }> = {
  made: { label: "Made · at the bar", tone: "ok" },
  preparing: { label: "Being prepared", tone: "gold" },
  sent: { label: "Sent to the bar", tone: "neutral" },
};

/**
 * W-07 (v2 Figma "Unpaid Kiosk", 22 Dec): kiosk orders the guest chose to pay at the bar, oldest first. Tapping one
 * opens Take payment (keyed into the POS) as a modal.
 */
export function UnpaidKiosk({ orders, selectedId, onPay }: { orders: UnpaidKioskOrder[]; selectedId?: string; onPay: (orderId: string) => void }) {
  const now = useNow(30_000);
  const list = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <section className="px-6 pb-8 pt-[22px]">
      <PageHeader title="Unpaid Kiosk" sub="Kiosk orders sent to the bar to pay on the POS" />
      {list.length === 0 ? (
        <p className="mt-8 text-sm text-muted">Nothing unpaid. Every kiosk order is paid.</p>
      ) : (
        <ul className="mt-[18px] grid gap-2.5">
          {list.map((o) => {
            const state = STATE[o.state];
            return (
              <li key={o.orderId}>
                <button
                  type="button"
                  onClick={() => onPay(o.orderId)}
                  aria-label={`Take payment for kiosk order ${o.number}`}
                  className={cn(
                    "block w-full rounded-2xl border bg-surface p-3.5 text-left active:opacity-80",
                    selectedId === o.orderId ? "border-gold" : "border-line",
                  )}
                >
                  <div className="flex items-baseline gap-2.5">
                    <span className="tnum font-display text-2xl leading-none">#{o.number}</span>
                    <span className="min-w-0 truncate text-sm font-bold">{o.guestName ?? "Guest"}</span>
                    <span className="tnum shrink-0 text-sm text-faint">
                      {timeOf(o.createdAt)}
                      {now ? ` · ${since(o.createdAt, now)}` : ""}
                    </span>
                    <span className="tnum ml-auto shrink-0 text-sm font-bold">{formatNaira(o.totalKobo)}</span>
                  </div>
                  <p className="mt-2 text-sm text-muted">{o.items.join(", ") || "No items"}</p>
                  <Pill tone={state.tone} className="mt-2 h-[26px] text-[13px]">
                    {state.label}
                  </Pill>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
