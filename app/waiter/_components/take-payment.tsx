"use client";

import { useState } from "react";
import { Keypad } from "@/components/ui/keypad";
import { useRun } from "@/components/staff/use-run";
import type { FloorTab, FloorTable } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { takeTabPayment } from "../actions";
import { ActionButton, Actions, Breakdown, Card, Choice, ErrorNote, Label, PageHeader, StatePill, fieldClass, tabLabel } from "./ui";

type Method = "card" | "transfer";

/**
 * W-06 (v2 Figma "Take payment (Bill 1, 2, 3)", 22 Dec): the amount to key into the POS, large; the two steps; the POS
 * reference and Paid. A split bill lists every Bill N as the guests' phones do: paid with its POS reference, paying
 * now, or still to pay.
 */
export function TakePayment({ table, tab, onBack, onPaid }: { table: FloorTable; tab: FloorTab; onBack: () => void; onPaid: () => void }) {
  const { run, pending, error } = useRun();
  const split = tab.splitAmounts;
  const billNo = tab.splitPaidCount + 1;
  const suggested = split?.[0] ?? tab.balanceKobo;
  const [custom, setCustom] = useState<number | null>(null);
  const amountKobo = custom ?? suggested;
  const [method, setMethod] = useState<Method>("card");
  const [reference, setReference] = useState("");
  const tooMuch = amountKobo > tab.balanceKobo;
  // Each payment on a bill has its own POS slip (22 Dec): a reference already on this bill is refused here, and by
  // the database (duplicate_pos_reference).
  const norm = (r: string) => r.replace(/\s/g, "").toUpperCase();
  const usedRef = Boolean(reference.trim()) && tab.payments.some((p) => norm(p.reference) === norm(reference));
  // The bills paid since the guests chose to split, oldest first, are Bill 1, 2…
  const sorted = [...tab.payments].sort((a, b) => (a.paidAt ?? "").localeCompare(b.paidAt ?? ""));
  const paidBills = split && tab.splitPaidCount > 0 ? sorted.slice(-tab.splitPaidCount) : [];

  return (
    <>
      <PageHeader title="Take payment" sub={`Table ${table.number} · everything has been served`} onBack={onBack} />

      <div className="mt-[18px] flex flex-col gap-3.5">
        <Card className="p-6 text-center">
          <p className="text-sm text-muted">Key this into the POS</p>
          <p className="tnum mt-1.5 text-[56px] font-bold leading-[1.45] tracking-[-0.02em]">{formatNaira(amountKobo)}</p>
          <p className="mt-0.5 text-sm font-semibold text-gold">
            {custom !== null ? "Another amount" : split ? `Bill ${billNo} of ${tab.splitPaidCount + split.length}` : tab.paidKobo > 0 ? "What's left" : tabLabel(tab)}
          </p>
          {custom === null ? (
            <button type="button" onClick={() => setCustom(0)} className="mt-3 min-h-10 rounded-xl px-3 text-sm font-semibold text-muted underline-offset-4 hover:underline">
              Take another amount
            </button>
          ) : (
            <div className="mx-auto mt-4 max-w-sm">
              <Keypad
                keyClassName="aspect-[2.4] text-xl bg-overlay"
                onDigit={(d) => setCustom((k) => Math.min(99_999_999_00, (Math.floor((k ?? 0) / 100) * 10 + Number(d)) * 100))}
                onBackspace={() => setCustom((k) => Math.floor((k ?? 0) / 1000) * 100)}
                extra={{ label: "Cancel", onPress: () => setCustom(null) }}
              />
            </div>
          )}
        </Card>

        <Card className="p-[18px]">
          <ol className="flex flex-col gap-3 text-sm">
            <li className="flex gap-3">
              <span className="font-bold text-gold">1</span>Key the amount into the POS and take the card or transfer payment.
            </li>
            <li className="flex gap-3">
              <span className="font-bold text-gold">2</span>When it says approved, enter the POS reference and tap Paid.
            </li>
          </ol>
          <Label className="mt-4">Paid by</Label>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            <Choice on={method === "card"} onClick={() => setMethod("card")} className="h-12 justify-center">
              Card
            </Choice>
            <Choice on={method === "transfer"} onClick={() => setMethod("transfer")} className="h-12 justify-center">
              Transfer
            </Choice>
          </div>
          <label className="mt-4 block">
            <Label>POS reference</Label>
            <input
              value={reference}
              onChange={(e) => setReference(e.target.value.toUpperCase().slice(0, 60))}
              autoCapitalize="characters"
              autoComplete="off"
              placeholder="From the slip, e.g. 004822"
              className={cn(fieldClass, "tnum mt-1.5 h-12")}
            />
          </label>
          {tooMuch && <p className="mt-3 text-sm text-[#f28b80]">That&apos;s more than what&apos;s left ({formatNaira(tab.balanceKobo)}).</p>}
          {usedRef && <p className="mt-3 text-sm text-[#f28b80]">That POS reference is already on this bill. Enter the reference from this payment&apos;s slip.</p>}
          {error && (
            <div className="mt-3">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          <div className="mt-3.5">
            <Actions cols="grid-cols-[1fr_2fr]">
              <ActionButton onClick={onBack}>Back</ActionButton>
              <ActionButton
                primary
                disabled={pending || amountKobo <= 0 || tooMuch || usedRef || !reference.trim()}
                onClick={() => run(() => takeTabPayment({ tabId: tab.id, amountKobo, reference, method }), onPaid)}
              >
                {pending ? "Saving…" : "Paid"}
              </ActionButton>
            </Actions>
          </div>
        </Card>

        <Card className="p-[18px]">
          <h2 className="text-sm font-bold">
            {tabLabel(tab)}
            {split ? " · split equally" : ""}
          </h2>
          {split && <p className="mt-1 text-sm text-[#a39e93]">Same bills as on the guests&apos; phones. What&apos;s left is shared by the bills not yet paid; leftover kobo goes on Bill 1.</p>}
          {(split || tab.payments.length > 0) && (
            <ul className="mt-1.5">
              {(split ? paidBills : sorted).map((p, i) => (
                <BillRow key={p.id} label={split ? `Bill ${i + 1}` : `Payment ${i + 1}`} amount={p.amountKobo} state={{ label: `Paid · POS ${p.reference}`, tone: "ok" }} />
              ))}
              {split?.map((a, i) => (
                <BillRow key={`due-${i}`} label={`Bill ${billNo + i}`} amount={a} state={i === 0 && custom === null ? { label: "Paying now", tone: "gold" } : { label: "Still to pay", tone: "neutral" }} />
              ))}
            </ul>
          )}
          <div className="mt-3.5">
            <Breakdown tab={tab} totalLabel={tabLabel(tab)} big={false} />
          </div>
          <div className="tnum mt-2.5 flex justify-between text-sm">
            <span className="text-muted">Left to pay</span>
            <span className="font-bold">{formatNaira(Math.max(0, tab.balanceKobo))}</span>
          </div>
        </Card>
      </div>
    </>
  );
}

function BillRow({ label, amount, state }: { label: string; amount: number; state: { label: string; tone: "ok" | "gold" | "neutral" } }) {
  return (
    <li className="flex items-center gap-3 border-b border-[#1f1d19] py-3">
      <span className="flex-1 text-sm font-bold">{label}</span>
      <span className="tnum text-sm">{formatNaira(amount)}</span>
      <StatePill {...state} />
    </li>
  );
}
