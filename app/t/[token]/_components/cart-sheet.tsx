"use client";

import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { Stepper } from "@/components/ui/stepper";
import type { useCart } from "@/components/ordering/use-cart";
import { formatNaira } from "@/lib/money";

type Props = {
  cart: ReturnType<typeof useCart>;
  firstOrder: boolean;
  /** The table's first order is still waiting for the waiter: more orders can be sent once it's confirmed. */
  waiting: boolean;
  sending: boolean;
  error: string | null;
  onSend: () => void;
  onAddMore: () => void;
};

/** T-03: review, then Send order. The first order at a table waits for the waiter to confirm it. */
export function CartSheet({ cart, firstOrder, waiting, sending, error, onSend, onAddMore }: Props) {
  return (
    <div className="flex flex-col">
      <div className="px-5 pb-2 pt-5">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong" />
        <h2 className="text-xl font-semibold tracking-tight">Your order</h2>
      </div>

      {cart.lines.length === 0 ? (
        <div className="px-5 pb-8 pt-4 text-center text-muted">Nothing here yet.</div>
      ) : (
        <ul className="divide-y divide-line px-5">
          {cart.lines.map((line) => (
            <li key={line.key} className="flex items-center gap-3 py-3.5">
              <Photo photo={line.photo ?? null} name={line.name} width={160} className="h-14 w-14 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold leading-snug">{line.name}</div>
                {line.detail && <div className="truncate text-xs text-muted">{line.detail}</div>}
                {line.notes && <div className="truncate text-xs text-muted">Note: {line.notes}</div>}
                <div className="tnum mt-0.5 text-sm text-muted">{formatNaira(line.unitPriceKobo * line.quantity)}</div>
              </div>
              <Stepper value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} min={0} label={`${line.name} quantity`} />
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-0 mt-2 flex flex-col gap-3 border-t border-line bg-surface/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
        <div className="flex items-baseline justify-between">
          <span className="text-muted">Items</span>
          <span className="tnum text-2xl font-semibold">{formatNaira(cart.totalKobo)}</span>
        </div>
        <p className="-mt-2 text-xs text-subtle">A 10% service fee and 5% consumption tax are added to your bill.</p>
        {waiting ? (
          <p className="rounded-lg bg-gold-soft px-3 py-2 text-sm">Your waiter is confirming the table&apos;s first order. You can send more as soon as it&apos;s confirmed.</p>
        ) : (
          firstOrder && cart.count > 0 && <p className="text-sm text-muted">Your waiter will confirm the table&apos;s first order, then it goes to the bar and kitchen.</p>
        )}
        {error && <p className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
        <div className="flex gap-2.5">
          <Button variant="secondary" size="lg" onClick={onAddMore} className="shrink-0">
            Add more
          </Button>
          <Button size="lg" block disabled={cart.count === 0 || sending || waiting} onClick={onSend}>
            {sending ? "Sending…" : "Send order"}
          </Button>
        </div>
        <p className="text-center text-xs text-subtle">You pay at the end, from your live bill.</p>
      </div>
    </div>
  );
}
