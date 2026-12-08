"use client";

import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { Stepper } from "@/components/ui/stepper";
import type { Cart } from "@/components/ordering/use-cart";
import { formatNaira } from "@/lib/money";

export function CartScreen({ cart, onContinue, onAddMore }: { cart: Cart; onContinue: () => void; onAddMore: () => void }) {
  if (cart.count === 0) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-6 p-10 text-center">
        <div className="text-3xl font-semibold tracking-tight">Your order is empty</div>
        <Button size="xl" onClick={onAddMore}>
          Browse the menu
        </Button>
      </div>
    );
  }
  return (
    <div className="flex min-h-full flex-col px-10 py-8">
      <ul className="flex flex-col divide-y divide-line">
        {cart.lines.map((line) => (
          <li key={line.key} className="flex items-center gap-5 py-5">
            <Photo photo={line.photo} name={line.name} width={240} className="h-24 w-24 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <div className="text-xl font-semibold leading-tight">{line.name}</div>
              {line.detail && <div className="mt-1 text-base text-muted">{line.detail}</div>}
              <div className="tnum mt-1 text-lg text-muted">{formatNaira(line.unitPriceKobo)} each</div>
            </div>
            <Stepper value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} size="lg" label={`${line.name} quantity`} />
            <div className="tnum w-[8rem] text-right text-xl font-semibold">{formatNaira(line.unitPriceKobo * line.quantity)}</div>
          </li>
        ))}
      </ul>

      <div className="mt-auto flex flex-col gap-6 pt-10">
        <div className="flex items-end justify-between border-t border-line pt-6">
          <span className="text-xl text-muted">Subtotal</span>
          <span className="tnum text-4xl font-semibold tracking-tight">{formatNaira(cart.totalKobo)}</span>
        </div>
        <p className="text-base text-subtle">
          Paying by card, transfer or USSD adds a small service charge that covers the payment fee. You&apos;ll see it before you pay. Paying at
          the bar has no service charge.
        </p>
        <div className="flex gap-4">
          <Button variant="secondary" size="xl" onClick={onAddMore} className="shrink-0 whitespace-nowrap">
            Add more
          </Button>
          <Button size="xl" block onClick={onContinue}>
            Continue
          </Button>
        </div>
      </div>
    </div>
  );
}
