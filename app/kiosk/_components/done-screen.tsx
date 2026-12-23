"use client";

import { useEffect, useState } from "react";
import { IconCheck } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/wordmark";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { formatNaira } from "@/lib/money";
import { KioskButton } from "./chrome";

const RETURN_AFTER_S = 15;

/**
 * K-06 (v2, 22 Dec): paid (or sent to the bar unpaid), the order number large, "Collect it at the bar", and the
 * on-screen receipt. No points panel for now (agreed 22 Dec). Back to the start after 15 s.
 */
export function DoneScreen({ view, guestName, viaPhone, onFinish }: { view: KioskOrderView; guestName: string; viaPhone: boolean; onFinish: () => void }) {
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
  const total = view.subtotalKobo + view.serviceChargeKobo;
  const date = new Intl.DateTimeFormat("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit", day: "numeric", month: "short" }).format(
    new Date(view.paidAt ?? view.createdAt),
  );
  const method = view.method === "transfer" ? "Bank transfer" : view.method === "ussd" ? "USSD" : view.method === "card" ? "Card" : null;

  return (
    <div id="kiosk-scroll" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-[2.07rem] pb-[1.55rem] pt-[1.8rem] no-scrollbar">
      <h1 className="flex items-center gap-[0.78rem] font-display text-[3.36rem] leading-none tracking-[-0.01em]">
        <span className={`flex size-[3.1rem] shrink-0 items-center justify-center rounded-full ${paid ? "bg-ok text-black" : "bg-gold text-black"}`}>
          <IconCheck className="size-[1.6rem]" strokeWidth={2.6} />
        </span>
        {paid ? `Paid. Thank you, ${guestName}` : `Sent to the bar, ${guestName}`}
      </h1>

      <div className="mt-[1.42rem] rounded-[1.03rem] bg-gold-soft px-[1.8rem] py-[1.3rem] text-center">
        <div className="text-[0.82rem] font-bold uppercase tracking-[0.12em] text-gold">Your order number</div>
        <div className="tnum font-display text-[6.2rem] leading-none text-fg">#{view.orderNumber}</div>
      </div>
      <p className="mt-[1.03rem] text-center text-[1.42rem] font-medium">
        {paid ? "Collect it at the bar. We'll call your name." : `Collect it at the bar and pay ${formatNaira(view.subtotalKobo)} on the card machine there.`}
      </p>

      <section className="mt-[1.42rem] rounded-[1.03rem] border border-line bg-surface p-[1.3rem]" aria-label="Receipt">
        <div className="mb-[0.86rem] flex items-center justify-between gap-4">
          <Wordmark className="text-[0.8rem]" />
          <span className="text-[0.82rem] text-muted">Receipt · Kiosk · {date}</span>
        </div>
        <ul className="flex flex-col gap-[0.35rem] text-[1.03rem]">
          {view.lines.map((l, i) => (
            <li key={i} className="flex justify-between gap-6">
              <span>
                {l.quantity} × {l.name}
                {l.options.length > 0 && <span className="block text-[0.86rem] text-muted">{l.options.join(" · ")}</span>}
              </span>
              <span className="tnum">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-[0.86rem] flex flex-col gap-[0.26rem] border-t border-line pt-[0.86rem] text-[1.03rem]">
          {paid && (
            <div className="flex justify-between text-muted">
              <span>Service charge</span>
              <span className="tnum">{formatNaira(view.serviceChargeKobo)}</span>
            </div>
          )}
          <div className="flex justify-between text-[1.3rem] font-bold">
            <span>{paid ? "Total paid" : "To pay at the bar"}</span>
            <span className="tnum">{formatNaira(paid ? total : view.subtotalKobo)}</span>
          </div>
          {paid && view.reference && (
            <div className="mt-[0.17rem] text-[0.78rem] text-subtle">
              Paystack{method ? ` · ${method}` : ""} · Ref {view.reference}
            </div>
          )}
        </div>
      </section>
      {paid && viaPhone && <p className="mt-[0.69rem] text-center text-[0.95rem] text-muted">This receipt is on your phone too.</p>}

      <div className="mt-auto flex flex-col gap-[0.52rem] pt-[1.3rem]">
        <KioskButton block onClick={onFinish}>
          Done
        </KioskButton>
        <div className="text-center text-[0.9rem] text-subtle">This screen goes back to the start in {left} seconds.</div>
      </div>
    </div>
  );
}
