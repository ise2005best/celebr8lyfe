"use client";

import { useState, useTransition } from "react";
import { LetterKeyboard } from "@/components/ui/letter-keyboard";
import { cartToOrderLines, type Cart } from "@/components/ordering/use-cart";
import { Pill } from "@/components/ui/pill";
import { soldOutIn } from "@/lib/drinks";
import { formatNaira } from "@/lib/money";
import type { Menu } from "@/lib/types";
import { placeKioskOrder, type PlacedKioskOrder } from "../actions";
import { BottomBar, KioskButton, KioskPage, KioskStepper } from "./chrome";

type Props = {
  cart: Cart;
  /** The live menu (refreshed within 5 s of a change), to mark lines that sold out after they were added (I-04). */
  menu: Menu;
  onBack: () => void;
  onPlaced: (order: PlacedKioskOrder, guestName: string) => void;
};

/**
 * K-04 checkout (v2, agreed 22 Dec): one question only, the guest's name, so the bar can call the order. No phone
 * number and no seat: every kiosk order is collected at the bar. The order is listed above, with steppers to change it.
 */
export function CheckoutScreen({ cart, menu, onBack, onPlaced }: Props) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // A line that sold out after it was added is marked with Take off, and payment waits until it's off.
  const anySoldOut = cart.lines.some((l) => soldOutIn(menu, l) !== null);
  const ready = Boolean(name.trim()) && cart.count > 0 && !anySoldOut;

  const typeName = (fn: (s: string) => string) =>
    setName((s) => {
      const next = fn(s).slice(0, 40);
      return next.replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase()); // Ada Okafor, not ada okafor
    });

  const submit = () => {
    if (!ready || pending) return;
    setError(null);
    start(async () => {
      const res = await placeKioskOrder({ name: name.trim(), seat: "bar", payAtBar: false, lines: cartToOrderLines(cart.lines) });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      onPlaced(res.data, name.trim());
    });
  };

  return (
    <KioskPage
      title="Checkout"
      onBack={onBack}
      footer={
        <BottomBar label={`${cart.count} ${cart.count === 1 ? "item" : "items"}`} amount={cart.totalKobo}>
          <KioskButton className="px-[2.6rem]" disabled={!ready || pending} onClick={submit}>
            {pending ? "One moment…" : "Continue to payment"}
          </KioskButton>
        </BottomBar>
      }
    >
      <ul className="mb-[1.42rem] shrink-0 rounded-[0.69rem] border border-line bg-surface px-[1.3rem] py-[0.6rem]" aria-label="Your order">
        {cart.lines.map((line) => {
          const out = soldOutIn(menu, line);
          return (
            <li key={line.key} className="flex items-center gap-[0.69rem] py-[0.26rem] text-[1.03rem]">
              <span className="min-w-0 flex-1">
                <span className={out ? "block truncate text-muted line-through" : "block truncate"}>
                  {line.name} x{line.quantity}
                </span>
                {line.detail && <span className="block truncate text-[0.82rem] text-muted">{line.detail}</span>}
                {out !== null && (
                  <Pill tone="bad" className="mt-[0.26rem] h-auto py-[0.2rem] text-[0.82rem]">
                    Sold out · {out} is out
                  </Pill>
                )}
              </span>
              <span className="tnum">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
              {out !== null ? (
                <KioskButton variant="utility" className="min-h-[3rem] px-[1.1rem]" onClick={() => cart.setQuantity(line.key, 0)} aria-label={`Take off ${line.name}`}>
                  Take off
                </KioskButton>
              ) : (
                <KioskStepper value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} label={`${line.name} quantity`} />
              )}
            </li>
          );
        })}
      </ul>
      {anySoldOut && (
        <div role="alert" className="mb-[1.03rem] shrink-0 rounded-[0.52rem] bg-[#331613] px-[1.03rem] py-[0.69rem] text-[1.03rem] text-[#f28b80]">
          Something in your order has just sold out. Take it off to carry on.
        </div>
      )}

      <h2 className="mb-[0.26rem] font-display text-[2.6rem] leading-[1.1] tracking-[-0.01em]">What&apos;s your name?</h2>
      <p className="mb-[1.03rem] text-[1.08rem] text-muted">So we can call your order when it&apos;s ready.</p>
      <input
        value={name}
        onChange={(e) => typeName(() => e.target.value)}
        inputMode="none"
        maxLength={40}
        autoComplete="off"
        autoCorrect="off"
        aria-label="Your name"
        placeholder="First name or nickname"
        className="min-h-[5.17rem] w-full shrink-0 rounded-[0.52rem] border border-line bg-raised px-[0.9rem] text-[2.2rem] font-semibold caret-gold outline-none placeholder:font-normal placeholder:text-subtle focus:border-gold/60"
      />
      {error && <div className="mt-[0.69rem] rounded-[0.52rem] bg-[#331613] px-[1.03rem] py-[0.69rem] text-[1.03rem] text-[#f28b80]">{error}</div>}

      <LetterKeyboard
        className="mt-auto pt-[1.3rem]"
        onLetter={(l) => typeName((s) => s + l.toLowerCase())}
        onBackspace={() => typeName((s) => s.slice(0, -1))}
        onSpace={() => typeName((s) => (s && !s.endsWith(" ") ? s + " " : s))}
      />
    </KioskPage>
  );
}
