"use client";

import { IconCheck } from "@/components/ui/icons";
import { Photo } from "@/components/ui/photo";
import { Wordmark } from "@/components/ui/wordmark";
import type { TabView } from "@/lib/data/table";
import { formatNaira } from "@/lib/money";
import { chargeRows, paidLines } from "./pay-summary";
import { Badge, Breakdown, Btn, Card, Centered } from "./ui";

const WHEN = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
// How each payment reads on the guest's receipt. The POS reference is for staff only and isn't shown (22 Dec).
const PAID_BY: Record<string, string> = { card: "Paid by card", transfer: "Paid by transfer", ussd: "Paid by USSD" };

/**
 * T-08, as the v2 Figma's receipt page (22 Dec): a green tick, "Thank you, {name}", then the receipt card. On screen
 * only; there is no printing. The Figma's points card waits for membership points.
 */
export function Receipt({ tableNumber, tab, onNewOrder, pending }: { tableNumber: number; tab: TabView; onNewOrder: () => void; pending: boolean }) {
  const shared = tab.type === "shared";
  const lines = paidLines(tab);
  const lastPaid = tab.payments.map((p) => p.paidAt).filter(Boolean).at(-1);
  const when = lastPaid ? WHEN.format(new Date(lastPaid)) : null;

  return (
    <Centered
      badge={
        <Badge tone="ok">
          <IconCheck className="size-[30px]" />
        </Badge>
      }
      title={`Thank you, ${tab.me.name}`}
      sub="Your table is settled. Have a lovely night."
    >
      <Card aria-label="Receipt" role="region" className="mt-[24px] w-full px-[20px] pb-[18px] pt-[20px] text-left">
        <Wordmark className="text-[14px]" />
        <p className="pt-[10px] text-[13px] leading-[18.85px] text-muted">
          Receipt · Table {tableNumber}
          {when && ` · ${when}`}
        </p>
        <ul className="border-b border-[#1f1d19] pt-[6px]">
          {lines.map((line) => (
            <li key={line.id} className="flex items-center gap-[12px] border-b border-[#1f1d19] py-[12px] last:border-b-0">
              <Photo photo={line.photo} name={line.name} station={line.station} width={120} className="size-[40px] shrink-0 rounded-[10px]" />
              <span className="min-w-0 flex-1 truncate text-[14px] leading-[20.3px] text-muted">
                <span className="font-bold text-fg">{line.name}</span> x{line.quantity}
                {shared && ` · ${line.mine ? "You" : (line.placedBy ?? "Guest")}`}
              </span>
              <span className="shrink-0 text-[14px] leading-[20.3px] text-fg">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <Breakdown rows={chargeRows(tab)} total={formatNaira(tab.paidKobo)} totalLabel="Total paid" />
        <ul className="flex flex-col gap-[6px] pt-[14px] text-[12px] leading-[17.4px] text-muted">
          {tab.payments.map((p, i) => (
            <li key={p.id} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">
                {tab.payments.length > 1 && `Bill ${i + 1} · `}{PAID_BY[p.method ?? "card"] ?? "Paid"}
              </span>
              {tab.payments.length > 1 && <span className="shrink-0">{formatNaira(p.amountKobo)}</span>}
            </li>
          ))}
        </ul>
      </Card>

      <Btn className="mt-[16px] w-full" onClick={onNewOrder} disabled={pending}>
        Start a new order
      </Btn>
    </Centered>
  );
}
