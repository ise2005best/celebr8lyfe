"use client";

import { Wordmark } from "@/components/ui/wordmark";
import type { TabView } from "@/lib/data/table";
import { formatNaira } from "@/lib/money";
import { Row, SummaryLine } from "./pay-summary";
import { Rule, TButton } from "./ui";

const WHEN = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const METHOD: Record<string, string> = { card: "Card", transfer: "Transfer", ussd: "USSD" };
const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

/** T-08, as the Figma's receipt page (20 Dec): thank you, then the receipt card. On screen only; there is no printing. */
export function Receipt({ tableNumber, tab, onNewOrder, pending }: { tableNumber: number; tab: TabView; onNewOrder: () => void; pending: boolean }) {
  const shared = tab.type === "shared";
  const lines = tab.orders.flatMap((o) => (o.status === "rejected" || o.status === "cancelled" ? [] : o.lines)).filter((l) => l.status !== "removed" && l.status !== "voided");
  const lastPaid = tab.payments.map((p) => p.paidAt).filter(Boolean).at(-1);
  const when = lastPaid ? WHEN.format(new Date(lastPaid)) : null;

  return (
    <div className="flex flex-col items-center px-[20px] pb-[60px] pt-[129px] text-center tab:px-[40px] tab:pb-[100px] tab:pt-[133px]">
      <h1 className="trim font-display text-[30px] leading-none text-white tab:text-[60px]">Thank you, {tab.me.name}</h1>
      <p className="trim mt-[13px] font-jakarta text-[10px] text-white/80 tab:mt-[25px] tab:text-[20px]">Your table is settled. Have a lovely night.</p>

      <section aria-label="Receipt" className="mt-[12px] w-full max-w-[362px] rounded-[10px] border border-gold-line bg-card px-[22px] pb-[18px] pt-[22px] text-left tab:mt-[38px] tab:max-w-[754px] tab:rounded-[20px] tab:px-[40px] tab:pb-[30px] tab:pt-[23px]">
        <Wordmark className="text-[12px] tab:text-[20px]" />
        <p className="trim mt-[8px] font-jakarta text-[10px] text-white/80 tab:mt-[10px] tab:text-[20px]">
          Receipt · Table {tableNumber}
          {when && ` · ${when}`}
        </p>
        <Rule className="mt-[17px] tab:mt-[24px]" />
        <ul>
          {lines.map((line) => (
            <SummaryLine key={line.id} line={line} shared={shared} />
          ))}
        </ul>
        <div className="flex flex-col gap-[10px] py-[10px] font-jakarta text-[10px] text-white tab:gap-[20px] tab:py-[22px] tab:text-[20px]">
          <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
          <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
          <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
        </div>
        <Rule />
        <div className="flex items-baseline justify-between pt-[12px] tab:pt-[19px]">
          <span className="trim font-jakarta text-[20px] font-semibold text-white tab:text-[30px]">Total paid</span>
          <span className="trim font-jakarta text-[20px] font-medium text-white tab:text-[30px]">{formatNaira(tab.paidKobo)}</span>
        </div>
        <ul className="mt-[19px] flex flex-col gap-[8px] font-jakarta text-[10px] text-white/80 tab:mt-[28px] tab:gap-[14px] tab:text-[20px]">
          {tab.payments.map((p) => (
            <li key={p.id} className="flex justify-between gap-3">
              <span className="trim truncate-trim">
                POS · {METHOD[p.method ?? "card"] ?? "Card"} · Ref {p.reference}
              </span>
              {tab.payments.length > 1 && <span className="trim">{formatNaira(p.amountKobo)}</span>}
            </li>
          ))}
        </ul>
      </section>

      <TButton className="mt-[20px] h-[35px] w-full max-w-[362px] tab:mt-[30px] tab:h-[50px] tab:max-w-[754px]" onClick={onNewOrder} disabled={pending}>
        Start a new order
      </TButton>
    </div>
  );
}
