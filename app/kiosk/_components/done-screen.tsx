"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { formatNaira } from "@/lib/money";

const RETURN_AFTER_S = 15;

/** K-06: paid confirmation with the order number and an on-screen receipt; back home after 15 s. */
export function DoneScreen({ view, guestName, onFinish }: { view: KioskOrderView; guestName: string; onFinish: () => void }) {
  const [left, setLeft] = useState(RETURN_AFTER_S);
  useEffect(() => {
    if (left <= 0) {
      onFinish();
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [left, onFinish]);

  const paid = view.state === "paid";
  const atBar = view.seat === "bar";
  const total = view.subtotalKobo + view.serviceChargeKobo;
  const time = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(
    new Date(view.paidAt ?? view.createdAt),
  );

  return (
    <div className="flex min-h-full flex-col items-center gap-8 px-10 py-12 text-center">
      <div className={`flex h-24 w-24 items-center justify-center rounded-full ${paid ? "bg-ok text-black" : "bg-fg text-bg"}`}>
        <IconCheck className="h-12 w-12" strokeWidth={2.4} />
      </div>
      <div>
        <div className="text-2xl text-muted">{paid ? `Thank you, ${guestName}. You've paid.` : `Thanks, ${guestName}. Your order is in.`}</div>
        <div className="mt-4 text-lg uppercase tracking-[0.2em] text-subtle">Your order number</div>
        <div className="tnum font-mono text-[8rem] font-semibold leading-none tracking-tight">#{view.orderNumber}</div>
      </div>
      <p className="max-w-[34rem] text-2xl font-medium">
        {paid
          ? atBar
            ? "Your order is with the bar. We'll call your number when it's ready to collect."
            : `Your order is with the bar and kitchen. We'll bring it to Table ${view.seat}.`
          : `Your order is with the bar. Pay ${formatNaira(view.subtotalKobo)} at the bar${atBar ? " when you collect it" : ""}.`}
      </p>

      <section className="w-full max-w-[36rem] rounded-lg border border-line bg-surface p-7 text-left">
        <div className="mb-4 flex items-center justify-between text-base text-muted">
          <span>Receipt</span>
          <span>{time}</span>
        </div>
        <ul className="flex flex-col gap-2 text-lg">
          {view.lines.map((l, i) => (
            <li key={i} className="flex justify-between gap-6">
              <span>
                {l.quantity} × {l.name}
                {l.options.length > 0 && <span className="block text-base text-muted">{l.options.join(" · ")}</span>}
              </span>
              <span className="tnum">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-lg">
          <div className="flex justify-between text-muted">
            <span>Subtotal</span>
            <span className="tnum">{formatNaira(view.subtotalKobo)}</span>
          </div>
          {paid && (
            <div className="flex justify-between text-muted">
              <span>Service charge</span>
              <span className="tnum">{formatNaira(view.serviceChargeKobo)}</span>
            </div>
          )}
          <div className="flex justify-between text-2xl font-semibold">
            <span>{paid ? "Paid" : "To pay at the bar"}</span>
            <span className="tnum">{formatNaira(paid ? total : view.subtotalKobo)}</span>
          </div>
          {paid && view.reference && (
            <div className="mt-1 text-sm text-subtle">
              {view.method ? `${view.method[0].toUpperCase()}${view.method.slice(1)} · ` : ""}Ref {view.reference}
            </div>
          )}
        </div>
      </section>

      <div className="mt-auto flex w-full max-w-[36rem] flex-col gap-3">
        <Button size="xl" block onClick={onFinish}>
          Done
        </Button>
        <div className="text-base text-subtle">Back to the start in {left}s</div>
      </div>
    </div>
  );
}
