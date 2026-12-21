"use client";

import { Button } from "@/components/ui/button";
import { since, timeOf } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import type { UnpaidKioskOrder } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { Section } from "./stock-screen";

/** W-07: kiosk orders the guest chose to pay at the bar, oldest first, each with Take payment (on the POS). */
export function UnpaidKiosk({ orders, onPay }: { orders: UnpaidKioskOrder[]; onPay: (orderId: string) => void }) {
  const now = useNow(30_000);
  const list = [...orders].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return (
    <Section title="Unpaid Kiosk">
      <p className="text-muted">Kiosk orders to be paid at the bar. They&apos;re already with the bar, marked Unpaid.</p>
      {list.length === 0 ? (
        <p className="mt-8 text-muted">Nothing unpaid. Every kiosk order is paid.</p>
      ) : (
        <ul className="mt-5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
          {list.map((o) => (
            <li key={o.orderId} className="flex flex-col rounded-xl border border-warn/50 bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="tnum text-lg font-semibold leading-tight">Kiosk #{o.number}</h3>
                <span className="shrink-0 rounded-md bg-warn/15 px-2 py-0.5 text-xs font-semibold text-warn">Unpaid</span>
              </div>
              <p className="mt-1 text-sm text-muted">
                {o.guestName ?? "Guest"} · {o.seat === "bar" ? "at the bar" : `Table ${o.seat}`}
              </p>
              <p className="tnum mt-3 text-3xl font-semibold tracking-tight">{formatNaira(o.totalKobo)}</p>
              <p className="mt-0.5 text-xs text-subtle">
                Ordered {timeOf(o.createdAt)}
                {now ? ` · ${since(o.createdAt, now)}` : ""}
              </p>
              <Button size="sm" block className="mt-3" onClick={() => onPay(o.orderId)}>
                Take payment
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
