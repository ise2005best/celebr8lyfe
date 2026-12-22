"use client";

import { useState, useTransition } from "react";
import { IconCheck } from "@/components/ui/icons";
import type { TabLine, TabView } from "@/lib/data/table";
import { cn } from "@/lib/cn";
import { formatNaira, splitEqually } from "@/lib/money";
import { requestBill } from "../actions";
import { Breakdown, Btn, Card, Page, pct, Stepper, TitleRow } from "./ui";

type Props = {
  token: string;
  tab: TabView;
  onBack: () => void;
  /** The waiter was called to take payment. */
  onRequested: () => void;
};

/** The lines that are still on the bill (not removed, voided, turned down or cancelled). */
export const paidLines = (tab: TabView): TabLine[] =>
  tab.orders.flatMap((o) => (o.status === "rejected" || o.status === "cancelled" ? [] : o.lines)).filter((l) => l.status !== "removed" && l.status !== "voided");

/** The bill's breakdown rows, as on the bill, the Summary and the receipt. */
export const chargeRows = (tab: TabView): [string, string][] => [
  ["Subtotal", formatNaira(tab.subtotalKobo)],
  [`Service fee (${pct(tab.serviceFeeBps)})`, formatNaira(tab.serviceFeeKobo)],
  [`Consumption tax (${pct(tab.consumptionTaxBps)})`, formatNaira(tab.consumptionTaxKobo)],
];

/**
 * T-07, as the v2 Figma's Summary pages (22 Dec): what's on the bill, then (shared tab) one person pays it all or split
 * equally among N, shown as Bill 1, Bill 2… (no names; Bill 1 also takes any leftover kobo), and "Call waiter to pay".
 */
export function PaySummary({ token, tab, onBack, onRequested }: Props) {
  const shared = tab.type === "shared";
  const [mode, setMode] = useState<"one" | "split">(shared && tab.splitCount && tab.splitCount > 1 ? "split" : "one");
  // Changing how we pay after some bills are paid: the payers still to pay.
  const [payers, setPayers] = useState(tab.splitCount && tab.splitCount > 1 ? Math.max(2, tab.splitCount - tab.splitPaidCount) : 2);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const count = shared && mode === "split" ? payers : 1;
  const balance = Math.max(0, tab.balanceKobo);
  const shares = balance > 0 ? splitEqually(balance, count) : [];
  const lines = paidLines(tab);
  const canPay = balance > 0 && !tab.awaitingConfirmation && tab.allServed;

  const call = () => {
    setError(null);
    start(async () => {
      const res = await requestBill({ token, payers: count });
      if (!res.ok) setError(res.message);
      else onRequested();
    });
  };

  return (
    <Page>
      <TitleRow title="Summary" onBack={onBack} sub={shared ? "Table’s bill" : `Your bill · ${tab.me.name}`} />

      <Card className="mt-[20px] px-[16px] pb-[16px] pt-[6px]">
        <ul className="border-b border-[#1f1d19] pb-[10px]">
          {lines.map((line) => (
            <li key={line.id} className="flex items-baseline gap-[12px] py-[10px] text-[14px] leading-[20.3px]">
              <span className="min-w-0 flex-1 truncate text-fg">
                {line.name} <span className="text-muted">x{line.quantity}</span>
              </span>
              <span className="shrink-0 text-fg">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
            </li>
          ))}
        </ul>
        <Breakdown
          rows={[...chargeRows(tab), ...(tab.paidKobo > 0 ? ([["Already paid", `−${formatNaira(tab.paidKobo)}`]] as [string, string][]) : [])]}
          total={formatNaira(tab.paidKobo > 0 ? balance : tab.totalKobo)}
          totalLabel={tab.paidKobo > 0 ? "Left to pay" : "Total"}
        />
      </Card>

      {shared ? (
        <>
          <h2 className="pt-[24px] text-[15px] font-bold leading-[21.75px] text-fg">How are you paying?</h2>
          <div className="grid grid-cols-2 gap-[10px] pt-[12px]">
            <Choice title="One person pays it all" sub="The whole table’s bill" chosen={mode === "one"} onClick={() => setMode("one")} />
            <Choice title="Split equally" sub="Between some of you" chosen={mode === "split"} onClick={() => setMode("split")} />
          </div>
          {mode === "split" && (
            <Card className="mt-[12px] px-[16px] pb-[16px] pt-[16px]">
              <p className="text-[13px] leading-[18.85px] text-muted">How many people are paying?</p>
              <div className="flex items-center gap-[8px] pt-[12px]">
                <Stepper value={payers} onChange={setPayers} min={2} max={30} size={48} lessLabel="Fewer payers" moreLabel="More payers" valueLabel="Number of payers" big />
              </div>
              <ul className="pt-[12px]">
                {shares.map((amount, i) => (
                  <li key={i} className="flex min-h-[40px] items-center justify-between border-t border-[#1f1d19] text-[14px] leading-[20.3px] text-fg">
                    <span>Bill {i + 1}</span>
                    <span className="font-bold">{formatNaira(amount)}</span>
                  </li>
                ))}
              </ul>
              <p className="border-t border-[#1f1d19] pt-[12px] text-[12px] leading-[17.4px] text-muted">Any kobo left over goes on Bill 1. Your waiter sees the same bills.</p>
            </Card>
          )}
        </>
      ) : (
        <Card className="mt-[12px] px-[16px] py-[14px]">
          <p className="text-[14px] leading-[20.3px] text-fg">Only your own items are on this bill.</p>
        </Card>
      )}

      {error && <p className="pt-[12px] text-[13px] leading-[18.85px] text-bad">{error}</p>}
      <p className="pt-[22px] text-center text-[13px] leading-[18.85px] text-muted">You’ll pay on your waiter’s POS by card or transfer.</p>
      <Btn className="mt-[12px] w-full" disabled={!canPay || pending} onClick={call}>
        {pending ? "Calling your waiter…" : "Call waiter to pay"}
      </Btn>
    </Page>
  );
}

function Choice({ title, sub, chosen, onClick }: { title: string; sub: string; chosen: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={chosen} className={cn("relative min-h-[66px] rounded-[14px] px-[14px] py-[12px] text-left active:opacity-85", chosen ? "bg-gold-soft" : "bg-raised")}>
      <span className={cn("block text-[14px] font-bold leading-[20.3px] text-fg", chosen && "pr-[20px]")}>{title}</span>
      <span className="block pt-[2px] text-[12px] leading-[17.4px] text-muted">{sub}</span>
      {chosen && <IconCheck className="absolute right-[12px] top-[13px] size-[16px] text-gold" />}
    </button>
  );
}
