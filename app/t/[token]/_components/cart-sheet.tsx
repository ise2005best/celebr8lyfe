"use client";

import { Photo } from "@/components/ui/photo";
import type { useCart } from "@/components/ordering/use-cart";
import { formatNaira } from "@/lib/money";
import { QtyBox } from "./drink-sheet";
import { Handle, Rule, TButton } from "./ui";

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

/** T-03 review, as the Figma: items with − and +, subtotal, then Add more and Send order. */
export function CartSheet({ cart, firstOrder, waiting, sending, error, onSend, onAddMore }: Props) {
  return (
    <div className="flex flex-col">
      <Handle className="mt-[11.5px] tab:mt-[15.5px]" />
      <h2 className="trim ml-[22px] mt-[20.5px] font-jakarta text-[20px] font-semibold leading-none text-white tab:ml-[54px] tab:mt-[28.5px] tab:text-[30px]">Your order</h2>

      {cart.lines.length === 0 ? (
        <p className="trim mx-[22px] mt-[26px] font-jakarta text-[10px] text-white/50 tab:mx-[54px] tab:mt-[40px] tab:text-[20px]">Nothing here yet.</p>
      ) : (
        <ul className="mt-[26px] flex flex-col gap-[12px] pl-[22px] pr-[21px] tab:mt-[40.5px] tab:gap-[20px] tab:pl-[54px] tab:pr-[50px]">
          {cart.lines.map((line) => (
            <li key={line.key} className="flex items-start">
              <Photo photo={line.photo ?? null} name={line.name} width={160} className="size-[50px] shrink-0 rounded-[10px] tab:size-[70px] tab:rounded-[20px]" />
              <div className="ml-[15px] flex min-w-0 flex-1 flex-col items-start pt-[10px] tab:ml-[25px] tab:pt-[9px]">
                <span className="trim w-full truncate-trim font-jakarta text-[12px] font-semibold text-white tab:text-[24px]">{line.name}</span>
                <span className="trim mt-[15.5px] font-jakarta text-[10px] text-white/50 tab:mt-[20px] tab:text-[20px]">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
                {(line.detail || line.notes) && (
                  <span className="trim mt-[8px] w-full truncate-trim font-jakarta text-[8px] text-white/50 tab:text-[14px]">{[line.detail, line.notes && `Note: ${line.notes}`].filter(Boolean).join(" · ")}</span>
                )}
              </div>
              <div className="ml-[8px] mt-[10px] flex items-center tab:ml-[16px]">
                <QtyBox label={`One less ${line.name}`} onClick={() => cart.setQuantity(line.key, line.quantity - 1)}>
                  -
                </QtyBox>
                <span className="trim w-[34.5px] text-center font-jakarta text-[10px] text-white tab:w-[48px] tab:text-[20px]">{line.quantity}</span>
                <QtyBox label={`One more ${line.name}`} onClick={() => cart.setQuantity(line.key, Math.min(50, line.quantity + 1))}>
                  +
                </QtyBox>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="sticky bottom-0 mt-[24px] bg-bg pb-[max(6px,env(safe-area-inset-bottom))] tab:mt-[34px] tab:pb-[max(14px,env(safe-area-inset-bottom))]">
        <Rule />
        <div className="flex items-baseline justify-between pl-[22px] pr-[21px] pt-[21.5px] tab:pl-[43px] tab:pr-[50px] tab:pt-[34px]">
          <span className="trim font-jakarta text-[16px] font-semibold text-white tab:text-[30px]">Subtotal</span>
          <span className="trim font-jakarta text-[16px] font-medium text-white tab:text-[30px]">{formatNaira(cart.totalKobo)}</span>
        </div>
        <p className="trim mx-[22px] mt-[26.5px] font-jakarta text-[10px] text-white/50 tab:mx-[43px] tab:mt-[60.5px] tab:text-[20px]">A 10% service fee and 5% consumption tax are added to your bill.</p>
        <p className="trim mx-[22px] mt-[14px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mx-[43px] tab:mt-[23px] tab:text-[20px] tab:leading-[25px]">
          {waiting
            ? "Your waiter is confirming the table’s first order. You can send more as soon as it’s confirmed."
            : firstOrder
              ? "Your waiter will confirm the table’s first order, then it goes to the bar and kitchen."
              : "It goes straight to the bar and kitchen."}
        </p>
        {error && <p className="trim mx-[22px] mt-[10px] font-jakarta text-[10px] leading-[14px] text-remove tab:mx-[43px] tab:mt-[15px] tab:text-[20px] tab:leading-[25px]">{error}</p>}
        <Rule className="mt-[9.5px] tab:mt-[27px]" />
        <div className="flex gap-[15px] pl-[16px] pr-[21px] pt-[15.5px] tab:gap-[34px] tab:pl-[43px] tab:pr-[50px] tab:pt-[23px]">
          <TButton tone="dark" className="h-[30px] w-[92px] tab:h-[50px] tab:w-[145px]" onClick={onAddMore}>
            Add more
          </TButton>
          <TButton className="h-[30px] flex-1 tab:h-[50px]" disabled={cart.count === 0 || sending || waiting} onClick={onSend}>
            {sending ? "Sending…" : "Send order"}
          </TButton>
        </div>
        <p className="trim mt-[10px] text-center font-jakarta text-[7px] text-white/50 tab:mt-[11px] tab:text-[12px]">You pay at the end, from your live bill.</p>
      </div>
    </div>
  );
}
