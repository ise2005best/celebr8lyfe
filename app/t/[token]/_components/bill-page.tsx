"use client";

import { useState, useTransition } from "react";
import { IconCard, IconCheck } from "@/components/ui/icons";
import { Photo } from "@/components/ui/photo";
import { Pill, type PillTone } from "@/components/ui/pill";
import type { TabLine, TabOrder, TabView } from "@/lib/data/table";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { removeMyLine, startTab } from "../actions";
import { Breakdown, Btn, Card, ConfirmSheet, Page, pct, TitleRow } from "./ui";

type Props = {
  token: string;
  tableNumber: number;
  tab: TabView;
  waiter: string | null;
  onBack: () => void;
  /** Opens the pay Summary page. */
  onPay: () => void;
  /** Opens the call-waiter sheet. */
  onHelp: () => void;
  /** Calls the waiter straight away (the guest has already been asked). */
  onHelpNow: () => void;
  onChanged: () => void;
  onOrderMore: () => void;
};

type Status = { text: string; tone: PillTone } | null;

/** What a line's status reads as on the guest's bill. */
function statusOf(line: TabLine, order: TabOrder): Status {
  if (line.status === "removed" || line.status === "voided") return { text: line.status === "voided" ? "Voided" : "Removed", tone: "neutral" };
  if (order.status === "awaiting_confirmation") return { text: "Waiting", tone: "gold" };
  if (order.status === "rejected") return { text: "Not accepted", tone: "bad" };
  if (order.status === "cancelled") return { text: "Cancelled", tone: "neutral" };
  if (line.voidPending) return { text: "Removal pending", tone: "neutral" };
  const place = line.station === "bar" ? "bar" : "kitchen";
  switch (line.status) {
    case "sent":
      return order.confirmed ? { text: "Confirmed by waiter", tone: "ok" } : { text: `Sent to the ${place}`, tone: "ok" };
    case "preparing":
      return { text: "Being prepared", tone: "gold" };
    case "ready":
      return { text: "Ready", tone: "ok" };
    default:
      return { text: line.status === "collected" ? "Collected" : "Served", tone: "neutral" };
  }
}

/** The bill's lines with their orders, oldest first. */
export const billLines = (tab: TabView) => tab.orders.flatMap((order) => order.lines.map((line) => ({ line, order })));

/**
 * T-04…T-07, as the v2 Figma ("Live bill", "Bill requested"): the lines with their status, the breakdown, Pay now once
 * everything's served, Order more and Call waiter, and Start my own tab instead. Once the waiter has been asked to take
 * payment: "{Waiter} is bringing the POS" and each Bill N still to pay.
 */
export function BillPage({ token, tableNumber, tab, waiter, onBack, onPay, onHelp, onHelpNow, onChanged, onOrderMore }: Props) {
  const [askPrivate, setAskPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const shared = tab.type === "shared";
  const canPay = tab.balanceKobo > 0 && !tab.awaitingConfirmation && tab.allServed;
  const lines = billLines(tab);
  const title = shared ? "Table’s bill" : "Your bill";

  const goPrivate = () => {
    setError(null);
    start(async () => {
      const res = await startTab({ token, type: "private" });
      if (!res.ok) setError(res.message ?? "Something went wrong. Please try again.");
      else {
        setAskPrivate(false);
        onChanged();
      }
    });
  };

  if (tab.billRequested) {
    return (
      <Page>
        <TitleRow title={title} onBack={onBack} />
        <BillRequested tab={tab} waiter={waiter} />
        <div className="flex justify-center pt-[22px]">
          <TextLink onClick={onPay}>Change how we pay</TextLink>
        </div>
      </Page>
    );
  }

  return (
    <Page>
      <TitleRow title={title} onBack={onBack} sub={`Table ${tableNumber} · ${shared ? (tab.others.length ? `with ${tab.others.join(", ")}` : "shared with your table") : "just your orders"}`} />

      <Card className="mt-[20px] px-[16px] pb-[16px] pt-[4px]">
        {lines.length === 0 ? (
          <p className="py-[20px] text-center text-[14px] leading-[20.3px] text-muted">No orders yet. Your items show up here as soon as you send them.</p>
        ) : (
          <RemovableLines token={token} lines={lines} shared={shared} helpPending={tab.helpPending} onHelpNow={onHelpNow} onChanged={onChanged} />
        )}
        {tab.subtotalKobo > 0 && (
          <div className="border-t border-[#1f1d19]">
            <Breakdown
              rows={[
                ["Subtotal", formatNaira(tab.subtotalKobo)],
                [`Service fee (${pct(tab.serviceFeeBps)})`, formatNaira(tab.serviceFeeKobo)],
                [`Consumption tax (${pct(tab.consumptionTaxBps)})`, formatNaira(tab.consumptionTaxKobo)],
                ...(tab.paidKobo > 0 ? ([["Already paid", `−${formatNaira(tab.paidKobo)}`]] as [string, string][]) : []),
              ]}
              total={formatNaira(Math.max(0, tab.paidKobo > 0 ? tab.balanceKobo : tab.totalKobo))}
              totalLabel={tab.paidKobo > 0 ? "Left to pay" : "Total"}
            />
          </div>
        )}
      </Card>

      {error && <p className="pt-[12px] text-[13px] leading-[18.85px] text-bad">{error}</p>}

      <Btn className="mt-[16px] w-full" disabled={!canPay} onClick={onPay}>
        Pay now
      </Btn>
      {tab.balanceKobo > 0 && !canPay && (
        <p className="pt-[12px] text-center text-[13px] leading-[18.85px] text-muted">
          {tab.awaitingConfirmation ? "You can order more and pay once your waiter confirms your first order." : "Pay now opens once everything is served."}
        </p>
      )}
      <div className="grid grid-cols-2 gap-[10px] pt-[12px]">
        <Btn variant="tint" size="md" onClick={onOrderMore} disabled={tab.awaitingConfirmation}>
          Order more
        </Btn>
        <Btn variant="tint" size="md" onClick={onHelp} disabled={tab.helpPending}>
          {tab.helpPending ? "Waiter is coming" : "Call waiter"}
        </Btn>
      </div>
      {shared && (
        <div className="flex justify-center pt-[22px]">
          <TextLink onClick={() => setAskPrivate(true)} disabled={pending}>
            Start my own tab instead
          </TextLink>
        </div>
      )}

      <ConfirmSheet
        open={askPrivate}
        onClose={() => setAskPrivate(false)}
        title="Start your own bill?"
        body="New orders will go on your own bill. What’s already ordered stays on the table’s bill."
        error={askPrivate ? error : null}
        actions={[
          { label: pending ? "Starting your bill…" : "Start my own bill", variant: "primary", disabled: pending, onClick: goPrivate },
          { label: "Cancel", variant: "secondary", onClick: () => setAskPrivate(false) },
        ]}
      />
    </Page>
  );
}

/** "{Waiter} is bringing the POS", then each Bill N with Paid or Still to pay, and what's left. */
function BillRequested({ tab, waiter }: { tab: TabView; waiter: string | null }) {
  const shared = tab.type === "shared";
  const count = tab.splitCount && tab.splitCount > 1 ? tab.splitCount : 1;
  // The same shares the waiter's tablet shows: what's left, among the payers who haven't paid yet. Bills already paid
  // (since the split was chosen) come first, with what was paid; anything paid before the split is one line below.
  const unpaid = tab.splitAmounts ?? (tab.balanceKobo > 0 ? [tab.balanceKobo] : []);
  const sinceSplit = count > 1 ? tab.splitPaidCount : tab.payments.length;
  const paid = tab.payments.slice(tab.payments.length - sinceSplit).map((p) => p.amountKobo);
  const paidBefore = tab.payments.slice(0, tab.payments.length - sinceSplit).reduce((s, p) => s + p.amountKobo, 0);
  const bills = [...paid.map((amount) => ({ amount, paid: true })), ...unpaid.map((amount) => ({ amount, paid: false }))];
  const heading = `${shared ? "Table’s bill" : "Your bill"} · ${count > 1 ? `split equally between ${count}` : "one person pays"}`;

  return (
    <>
      <Card className="mt-[20px] flex flex-col items-center px-[20px] pb-[24px] pt-[22px] text-center">
        <div className="flex size-[60px] items-center justify-center rounded-full bg-gold-soft text-gold">
          <IconCard className="size-[28px]" />
        </div>
        <h2 className="pt-[14px] font-display text-[28px] leading-[1.15] tracking-[-0.01em] text-fg tab:text-[32px]">{waiter ?? "Your waiter"} is bringing the POS</h2>
        <p className="pt-[8px] text-[14px] leading-[20.3px] text-muted">Pay by card or transfer when they arrive.</p>
      </Card>

      <Card className="mt-[16px] px-[16px] pb-[18px] pt-[18px]">
        <p className="text-[13px] leading-[18.85px] text-muted">{heading}</p>
        <ul className="pt-[4px]">
          {bills.map((b, i) => (
            <li key={i} className="flex min-h-[53px] items-center gap-[12px] border-b border-[#1f1d19]">
              <span className="flex-1 text-[14px] font-semibold leading-[20.3px] text-fg">Bill {i + 1}</span>
              <span className="text-[14px] font-semibold leading-[20.3px] text-fg">{formatNaira(b.amount)}</span>
              {b.paid ? (
                <Pill tone="ok" dot={false}>
                  <IconCheck className="size-[12px]" /> Paid
                </Pill>
              ) : (
                <Pill tone="gold" dot={false}>
                  Still to pay
                </Pill>
              )}
            </li>
          ))}
        </ul>
        {paidBefore > 0 && <p className="pt-[12px] text-[13px] leading-[18.85px] text-muted">{formatNaira(paidBefore)} was paid before the split.</p>}
        <div className="flex items-start justify-between pt-[16px]">
          <span className="text-[14px] leading-[20.3px] text-muted">Left to pay</span>
          <span className="text-[20px] font-bold leading-[29px] text-fg">{formatNaira(Math.max(0, tab.balanceKobo))}</span>
        </div>
      </Card>
    </>
  );
}

/** A 14 px gold underlined link, as "Start my own tab instead". */
export function TextLink({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="relative text-[14px] font-medium leading-[20.3px] text-gold underline underline-offset-[3px] after:absolute after:-inset-x-[8px] after:-inset-y-[10px] disabled:opacity-50">
      {children}
    </button>
  );
}

/**
 * Bill lines with Remove: before the waiter confirms the table's first order the guest's own item comes straight off
 * (after a confirm); once it has gone to the bar or kitchen, Remove explains why it can't, with Call waiter.
 */
export function RemovableLines({
  token,
  lines,
  shared,
  helpPending,
  onHelpNow,
  onChanged,
}: {
  token: string;
  lines: { line: TabLine; order: TabOrder }[];
  shared: boolean;
  helpPending: boolean;
  onHelpNow: () => void;
  onChanged: () => void;
}) {
  const [confirmRemove, setConfirmRemove] = useState<TabLine | null>(null);
  const [tooLate, setTooLate] = useState<TabLine | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = (line: TabLine) => {
    setError(null);
    start(async () => {
      const res = await removeMyLine({ token, lineId: line.id });
      if (!res.ok) setError(res.message ?? "Something went wrong. Please try again.");
      else {
        setConfirmRemove(null);
        onChanged();
      }
    });
  };

  return (
    <>
      <ul>
        {lines.map(({ line, order }) => (
          <BillLine
            key={line.id}
            line={line}
            status={statusOf(line, order)}
            shared={shared}
            onRemove={() => {
              setError(null);
              if (line.removable) setConfirmRemove(line);
              else setTooLate(line);
            }}
          />
        ))}
      </ul>

      <ConfirmSheet
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        title={`Remove ${confirmRemove?.name ?? "this item"}?`}
        body="Your waiter hasn’t confirmed it yet, so it comes straight off your bill."
        error={confirmRemove ? error : null}
        actions={[
          { label: pending ? "Removing…" : "Remove it", variant: "primary", disabled: pending, onClick: () => confirmRemove && remove(confirmRemove) },
          { label: "Keep it", variant: "secondary", onClick: () => setConfirmRemove(null) },
        ]}
      />

      <ConfirmSheet
        open={Boolean(tooLate)}
        onClose={() => setTooLate(null)}
        title={tooLate ? `${tooLate.name} can’t be removed` : ""}
        body={tooLate ? tooLateBody(tooLate) : ""}
        actions={[
          {
            label: helpPending ? "Waiter is coming" : "Call waiter",
            variant: "primary",
            disabled: helpPending,
            onClick: () => {
              setTooLate(null);
              onHelpNow();
            },
          },
          { label: "Close", variant: "secondary", onClick: () => setTooLate(null) },
        ]}
      />
    </>
  );
}

// v2 copy (22 Dec): name the item, say why, and point to the waiter.
function tooLateBody(line: TabLine) {
  const place = line.station === "bar" ? "bar" : "kitchen";
  const why = line.status === "sent" ? `It’s already gone to the ${place}` : line.status === "ready" ? "It’s already ready" : `The ${place} has already started it`;
  return `${why}, so it can’t come off the bill from here. If something’s wrong, your waiter can help.`;
}

/** One bill line: photo, name and price; quantity, who ordered it (shared tab) and the status pill; Remove under the price. */
function BillLine({ line, status, shared, onRemove }: { line: TabLine; status: Status; shared: boolean; onRemove: () => void }) {
  const gone = line.status === "removed" || line.status === "voided";
  const removable = !gone && !line.voidPending && line.mine && line.status !== "served" && line.status !== "collected" && status?.tone !== "bad" && status?.text !== "Cancelled";
  const extra = [line.options.join(" · "), line.notes && `Note: ${line.notes}`].filter(Boolean).join(" · ");
  const who = shared ? ` · ${line.mine ? "You" : (line.placedBy ?? "Guest")}` : "";
  return (
    <li className="flex gap-[12px] border-b border-[#1f1d19] py-[16px] last:border-b-0">
      <Photo photo={line.photo} name={line.name} station={line.station} width={120} className={cn("size-[48px] shrink-0 rounded-[10px]", gone && "grayscale")} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-[10px]">
          <p className={cn("min-w-0 flex-1 truncate text-[14px] font-bold leading-[20.3px]", gone ? "text-muted line-through" : "text-fg")}>{line.name}</p>
          <span className={cn("shrink-0 text-[14px] font-bold leading-[20.3px]", gone ? "text-muted line-through" : "text-fg")}>{formatNaira(line.unitPriceKobo * line.quantity)}</span>
        </div>
        <div className="flex items-center gap-[8px] pt-[6px]">
          <span className="shrink-0 text-[12px] leading-[17.4px] text-muted">
            x{line.quantity}
            {who}
          </span>
          {status && (
            <Pill tone={status.tone} className="min-w-0 overflow-hidden">
              <span className="truncate">{status.text}</span>
            </Pill>
          )}
          {removable && (
            <button type="button" onClick={onRemove} aria-label={`Remove ${line.name}`} className="relative ml-auto shrink-0 text-[13px] font-medium leading-[18.85px] text-gold underline underline-offset-[3px] after:absolute after:-inset-x-[8px] after:-inset-y-[11px]">
              Remove
            </button>
          )}
        </div>
        {extra && <p className="truncate pt-[6px] text-[12px] leading-[17.4px] text-muted">{extra}</p>}
      </div>
    </li>
  );
}
