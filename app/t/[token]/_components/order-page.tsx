"use client";

import type { ReactNode } from "react";
import { Photo } from "@/components/ui/photo";
import { Pill } from "@/components/ui/pill";
import { IconWifiOff } from "@/components/ui/icons";
import type { useCart } from "@/components/ordering/use-cart";
import { formatNaira } from "@/lib/money";
import { Btn, Card, Page, Stepper, TitleRow } from "./ui";

type Cart = ReturnType<typeof useCart>;

type Props = {
  cart: Cart;
  /** The Join Table card, when this guest hasn't joined yet (it sends the order once joined). */
  join: ReactNode;
  firstOrder: boolean;
  /** I-04: what ran out for a line, or null. A sold-out line holds back Send until it's taken off. */
  soldOut: (line: Cart["lines"][number]) => string | null;
  /** The table's first order is still waiting for the waiter: more orders can be sent once it's confirmed. */
  waiting: boolean;
  sending: boolean;
  error: string | null;
  onBack: () => void;
  onSend: () => void;
};

/**
 * T-03 Your order, as the v2 Figma ("First order: join" · Phone 402 / Tablet 834): the items with − and +, the
 * subtotal and the fees note, then either the Join Table card (first time) or Send order.
 */
export function OrderPage({ cart, join, firstOrder, soldOut, waiting, sending, error, onBack, onSend }: Props) {
  const anySoldOut = cart.lines.some((l) => soldOut(l) !== null);
  return (
    <Page>
      <TitleRow title="Your order" onBack={onBack} />
      <div className="pt-[20px]">
        <OrderCard cart={cart} soldOut={soldOut} />
      </div>

      {cart.count > 0 &&
        (join ? (
          <div className="pt-[14px]">{join}</div>
        ) : (
          <div className="flex flex-col gap-[14px] pt-[16px]">
            <p className="text-[13px] leading-[18.85px] text-muted">
              {waiting
                ? "Your waiter is confirming the table’s first order. You can send more as soon as it’s confirmed."
                : firstOrder
                  ? "Your waiter will confirm the table’s first order, then it goes to the bar and kitchen."
                  : "It goes straight to the bar and kitchen. You pay at the end, from your live bill."}
            </p>
            {anySoldOut && <p className="text-[13px] leading-[18.85px] text-bad">Something in your order just sold out. Take it off to send the rest.</p>}
            {error && !anySoldOut && <p className="text-[13px] leading-[18.85px] text-bad">{error}</p>}
            <Btn className="w-full" disabled={sending || waiting || anySoldOut} onClick={onSend}>
              {sending ? "Sending…" : "Send order"}
            </Btn>
          </div>
        ))}
    </Page>
  );
}

/** The items card: photo, name and price, − n +; then the subtotal and the note about fees. */
function OrderCard({ cart, soldOut }: { cart: Cart; soldOut: Props["soldOut"] }) {
  if (cart.lines.length === 0) {
    return (
      <Card className="px-[16px] py-[20px]">
        <p className="text-[14px] leading-[20.3px] text-muted">Nothing here yet. Add something from the menu.</p>
      </Card>
    );
  }
  return (
    <Card className="px-[16px] pb-[14px] pt-[6px]">
      <ul>
        {cart.lines.map((line) => {
          const out = soldOut(line);
          return (
          <li key={line.key} className="flex items-center gap-[12px] border-b border-[#1f1d19] py-[12px]">
            <Photo photo={line.photo ?? null} name={line.name} width={160} className="size-[48px] shrink-0 rounded-[12px]" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-semibold leading-[20.3px]">{line.name}</p>
              <p className="text-[13px] leading-[18.85px] text-muted">{formatNaira(line.unitPriceKobo * line.quantity)}</p>
              {(line.detail || line.notes) && <p className="truncate text-[12px] leading-[17.4px] text-faint">{[line.detail, line.notes && `Note: ${line.notes}`].filter(Boolean).join(" · ")}</p>}
              {out !== null && (
                <Pill tone="bad" className="mt-[6px]">
                  Sold out · {out} is out
                </Pill>
              )}
            </div>
            {out !== null ? (
              <Btn variant="secondary" size="sm" onClick={() => cart.setQuantity(line.key, 0)} aria-label={`Take off ${line.name}`}>
                Take off
              </Btn>
            ) : (
              <Stepper size={34} value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} lessLabel={`One less ${line.name}`} moreLabel={`One more ${line.name}`} />
            )}
          </li>
          );
        })}
      </ul>
      <div className="flex justify-between pt-[12px] text-[14px] font-bold leading-[20.3px]">
        <span>Subtotal</span>
        <span>{formatNaira(cart.totalKobo)}</span>
      </div>
      <p className="pt-[4px] text-[12px] leading-[17.4px] text-faint">10% service fee and 5% consumption tax are added to your bill.</p>
    </Card>
  );
}

/**
 * "Your order wasn't sent", as the v2 Figma (Order not sent · Phone 402): shown only when a send fails outright (an
 * order tapped offline is held and resent by itself). The items stay, marked Not sent, with Try again.
 */
export function NotSentPage({ cart, tableNumber, waiter, sending, onRetry, onMenu }: { cart: Cart; tableNumber: number; waiter: string | null; sending: boolean; onRetry: () => void; onMenu: () => void }) {
  return (
    <Page>
      <TitleRow title="Your order" onBack={onMenu} sub={`Table ${tableNumber}`} />
      <div role="alert" className="mt-[20px] flex gap-[12px] rounded-[16px] border border-[#5a2a26] bg-[#1e1110] p-[16px]">
        <span className="flex size-[32px] shrink-0 items-center justify-center rounded-full bg-[#331613] text-bad">
          <IconWifiOff className="size-[18px]" />
        </span>
        <div>
          <h1 className="text-[16px] font-bold leading-[23.2px]">Your order wasn’t sent</h1>
          <p className="pt-[4px] text-[13px] leading-[18.85px] text-muted">
            Your phone lost its connection. Nothing has gone to {waiter ?? "your waiter"} or onto the bill. Your order is saved here, so you can send it again once you’re back online.
          </p>
        </div>
      </div>

      <Card className="mt-[14px] px-[16px] pb-[14px] pt-[6px]">
        <ul aria-label="Not sent">
          {cart.lines.map((l) => (
            <li key={l.key} className="flex items-center gap-[12px] border-b border-[#1f1d19] py-[14px]">
              <Photo photo={l.photo ?? null} name={l.name} width={160} className="size-[48px] shrink-0 rounded-[12px]" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold leading-[20.3px]">
                  {l.name} <span className="font-normal text-muted">x{l.quantity}</span>
                </p>
                <Pill tone="bad" className="mt-[6px]">
                  Not sent
                </Pill>
              </div>
              <span className="text-[14px] font-semibold leading-[20.3px]">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-between pt-[12px] text-[14px] font-bold leading-[20.3px]">
          <span>Subtotal</span>
          <span>{formatNaira(cart.totalKobo)}</span>
        </div>
      </Card>

      <Btn className="mt-[16px] w-full" disabled={sending || cart.count === 0} onClick={onRetry}>
        {sending ? "Sending…" : "Try again"}
      </Btn>
      <p className="pt-[12px] text-center text-[13px] leading-[18.85px] text-muted">Still no luck? Check your Wi-Fi or data, or ask {waiter ?? "your waiter"} to add it for you.</p>
      <Btn variant="secondary" className="mt-[12px] w-full" onClick={onMenu}>
        Back to menu
      </Btn>
    </Page>
  );
}
