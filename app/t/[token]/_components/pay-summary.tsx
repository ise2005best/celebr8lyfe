"use client";

import { useState, useTransition } from "react";
import { Photo } from "@/components/ui/photo";
import type { TabLine, TabView } from "@/lib/data/table";
import { cn } from "@/lib/cn";
import { formatNaira, splitEqually } from "@/lib/money";
import { requestBill } from "../actions";
import { Rule, TButton, TitleRow } from "./ui";

type Props = {
  token: string;
  tableNumber: number;
  tab: TabView;
  waiter: string | null;
  onBack: () => void;
  /** The waiter was called to take payment. */
  onRequested: () => void;
};

/**
 * T-07, as the Figma's Summary pages (20 Dec): what's on the bill, then (shared tab) one person pays or split equally
 * among N, shown as Bill 1, Bill 2… (no names; Bill 1 also takes any leftover kobo), and "Call waiter to pay".
 */
export function PaySummary({ token, tableNumber, tab, waiter, onBack, onRequested }: Props) {
  const shared = tab.type === "shared";
  const [mode, setMode] = useState<"one" | "split">(shared && tab.splitCount && tab.splitCount > 1 ? "split" : "one");
  const [payers, setPayers] = useState(tab.splitCount && tab.splitCount > 1 ? tab.splitCount : 2);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const count = shared && mode === "split" ? payers : 1;
  const balance = Math.max(0, tab.balanceKobo);
  const shares = balance > 0 ? splitEqually(balance, count) : [];
  const lines = tab.orders.flatMap((o) => (o.status === "rejected" || o.status === "cancelled" ? [] : o.lines)).filter((l) => l.status !== "removed" && l.status !== "voided");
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
    <div className="pb-[60px] pt-[30px] tab:pb-[100px] tab:pt-[55px]">
      <TitleRow title="Summary" onBack={onBack} />
      <p className="ml-[53px] mt-[9px] flex items-center gap-[5px] font-jakarta text-[10px] text-white/50 tab:ml-[110px] tab:mt-[14px] tab:gap-[10px] tab:text-[20px]">
        <span className="trim">Table {tableNumber}</span>
        <span className="size-[2px] rounded-full bg-white/50 tab:size-[4px]" />
        <span className="trim">{shared ? "Shared tab" : "Your tab"}</span>
      </p>

      <div className="mx-[21px] mt-[16px] tab:mx-[50px] tab:mt-[36px]">
        <Rule />
        <ul>
          {lines.map((line) => (
            <SummaryLine key={line.id} line={line} shared={shared} />
          ))}
        </ul>

        <div className="flex flex-col gap-[10px] py-[9.5px] font-jakarta text-[10px] text-white tab:gap-[20px] tab:py-[27px] tab:text-[20px]">
          <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
          <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
          <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
          {tab.paidKobo > 0 && <Row label="Already paid" value={`−${formatNaira(tab.paidKobo)}`} />}
          <Row label="Total" value={formatNaira(tab.totalKobo)} strong />
        </div>
        <Rule className="mt-[6px] tab:mt-0" />
        <div className="flex items-baseline justify-between py-[14px] tab:py-[25px]">
          <span className="flex items-baseline gap-[5px] tab:gap-[9px]">
            <span className="trim font-jakarta text-[16px] font-semibold text-white tab:text-[30px]">{tab.paidKobo > 0 ? "Left to pay" : "Total"}</span>
            <span className="trim font-jakarta text-[10px] text-white/50 tab:text-[20px]">incl. service fee and tax</span>
          </span>
          <span className="trim font-jakarta text-[16px] font-medium text-white tab:text-[30px]">{formatNaira(balance)}</span>
        </div>
        <Rule />

        {shared ? (
          <>
            <div className="mt-[20px] flex flex-col gap-[10px] tab:mt-[29px] tab:flex-row tab:gap-[14px]">
              <Choice title="One person pays it all" sub={`${waiter ?? "Your waiter"} brings the POS for ${formatNaira(balance)}.`} chosen={mode === "one"} onClick={() => setMode("one")} />
              <Choice title="Split equally" sub="Choose how many people are paying." chosen={mode === "split"} onClick={() => setMode("split")} />
            </div>
            {mode === "split" && (
              <div className="mt-[13px] rounded-[10px] bg-card px-[22px] pb-[14px] pt-[8px] ring-1 ring-inset ring-gold-line tab:mt-[24px] tab:rounded-[20px] tab:pb-[18px] tab:pt-[12px]">
                <div className="flex items-center">
                  <span className="trim flex-1 font-jakarta text-[10px] font-medium text-white tab:text-[20px]">Number of people paying</span>
                  <Step label="Fewer payers" onClick={() => setPayers((p) => Math.max(2, p - 1))} disabled={payers <= 2}>
                    −
                  </Step>
                  <span className="trim w-[34px] text-center font-jakarta text-[10px] text-white tab:w-[60px] tab:text-[20px]" aria-label="Number of payers">
                    {payers}
                  </span>
                  <Step label="More payers" onClick={() => setPayers((p) => Math.min(30, p + 1))} disabled={payers >= 30}>
                    +
                  </Step>
                </div>
                <ul className="mt-[8px] tab:mt-[9px]">
                  {shares.map((amount, i) => (
                    <li key={i} className="flex h-[35px] items-center justify-between border-t border-white/10 font-jakarta text-[10px] text-white tab:h-[46px] tab:text-[20px]">
                      <span className="trim">Bill {i + 1}</span>
                      <span className="trim">{formatNaira(amount)}</span>
                    </li>
                  ))}
                </ul>
                <p className="trim border-t border-white/10 pt-[10px] font-jakarta text-[8px] text-white/50 tab:pt-[14px] tab:text-[12px]">Any leftover kobo goes to Bill 1.</p>
              </div>
            )}
          </>
        ) : null}

        {error && <p className="trim mt-[13px] font-jakarta text-[10px] leading-[14px] text-remove tab:mt-[20px] tab:text-[20px] tab:leading-[25px]">{error}</p>}
        <TButton className={cn("h-[35px] w-full tab:h-[50px]", shared ? "mt-[13px] tab:mt-[24px]" : "mt-[21px] tab:mt-[26px]")} disabled={!canPay || pending} onClick={call}>
          {pending ? "Calling your waiter…" : "Call waiter to pay"}
        </TButton>
        {!shared && <p className="trim mt-[11px] text-center font-jakarta text-[8px] text-white/50 tab:mt-[20px] tab:text-[20px]">Only your own items are on this bill.</p>}
      </div>
    </div>
  );
}

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

/** A bill line as on the Summary: photo, name, quantity and who ordered it; price on the right. */
export function SummaryLine({ line, shared }: { line: TabLine; shared: boolean }) {
  return (
    <li className="relative h-[79px] border-b border-white/10 tab:h-[127px]">
      <Photo photo={line.photo} name={line.name} station={line.station} width={160} className="absolute left-px top-[15.5px] size-[50px] rounded-[10px] tab:left-[4px] tab:top-[24px] tab:size-[70px] tab:rounded-[20px]" />
      <span className="trim absolute left-[66px] right-[80px] top-[25.5px] truncate-trim font-jakarta text-[12px] font-semibold text-white tab:left-[99px] tab:right-[140px] tab:top-[33px] tab:text-[24px]">{line.name}</span>
      <span className="absolute left-[66px] top-[45.5px] flex items-center gap-[5px] tab:left-[99px] tab:top-[66px] tab:gap-[12px]">
        <span className="trim font-jakarta text-[10px] text-white/50 tab:text-[20px]">X{line.quantity}</span>
        {shared && (
          <span className="flex h-[13px] min-w-[33px] items-center justify-center rounded-[2px] bg-field px-[5px] font-jakarta text-[8px] text-white tab:h-[20px] tab:min-w-[62px] tab:rounded-[4px] tab:px-[10px] tab:text-[12px]">
            <span className="trim">{line.mine ? "You" : (line.placedBy ?? "Guest")}</span>
          </span>
        )}
      </span>
      <span className="trim absolute right-0 top-[22.5px] font-jakarta text-[10px] font-medium text-white tab:right-[4px] tab:top-[33px] tab:text-[20px]">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
    </li>
  );
}

export function Row({ label, value, strong }: { label: React.ReactNode; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-3", strong && "font-semibold")}>
      <span className="trim">{label}</span>
      <span className="trim">{value}</span>
    </div>
  );
}

function Choice({ title, sub, chosen, onClick }: { title: string; sub: string; chosen: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={chosen}
      className={cn("relative h-[55px] w-full rounded-[10px] border bg-card text-left active:opacity-85 tab:h-[84px] tab:flex-1", chosen ? "border-gold" : "border-gold-line")}
    >
      <span className="trim absolute left-[16px] top-[16px] font-jakarta text-[10px] font-medium text-white tab:left-[24px] tab:top-[24px] tab:text-[20px]">{title}</span>
      <span className="trim absolute left-[16px] right-[30px] top-[33px] truncate-trim font-jakarta text-[8px] text-white/50 tab:left-[24px] tab:top-[51px] tab:text-[12px]">{sub}</span>
      <span className={cn("absolute right-[14px] top-[7px] size-[10px] rounded-full tab:right-[11px] tab:top-[9px]", chosen ? "bg-gold" : "ring-1 ring-inset ring-white/50")} />
    </button>
  );
}

function Step({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="relative flex size-[30px] items-center justify-center rounded-[5px] bg-field font-jakarta text-[12px] text-white after:absolute after:-inset-[5px] active:opacity-75 disabled:text-white/30 tab:size-[50px] tab:rounded-[10px] tab:text-[24px] tab:after:inset-0"
    >
      {children}
    </button>
  );
}
