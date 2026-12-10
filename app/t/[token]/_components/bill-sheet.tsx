"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { IconArrowLeft } from "@/components/ui/icons";
import { Stepper } from "@/components/ui/stepper";
import type { TabLine, TabView } from "@/lib/data/table";
import { formatNaira, splitEqually } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { LineStatus } from "@/lib/types";
import { removeMyLine, requestBill, startTab } from "../actions";

type Props = {
  token: string;
  tableNumber: number;
  tab: TabView;
  onHelp: () => void;
  onChanged: () => void;
  onOrderMore: () => void;
};

const LINE_LABEL: Record<LineStatus, string> = {
  sent: "Sent",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  collected: "Collected",
  removed: "Removed",
  voided: "Voided",
};

const LINE_TONE: Partial<Record<LineStatus, string>> = {
  preparing: "bg-warn/15 text-warn",
  ready: "bg-ok/15 text-ok",
};

const timeFmt = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

/** T-04…T-08: the live bill. Items and their status, remove until started, ready to pay, receipt once paid. */
export function BillSheet({ token, tableNumber, tab, onHelp, onChanged, onOrderMore }: Props) {
  const [paying, setPaying] = useState(false);
  const [payers, setPayers] = useState(tab.splitCount && tab.splitCount > 1 ? tab.splitCount : 1);
  const [mode, setMode] = useState<"one" | "split">(tab.splitCount && tab.splitCount > 1 ? "split" : "one");
  const [confirmRemove, setConfirmRemove] = useState<TabLine | null>(null);
  const [askPrivate, setAskPrivate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const settled = tab.status === "closed" || (tab.balanceKobo <= 0 && tab.paidKobo > 0);
  const count = mode === "split" ? payers : 1;
  const amounts = tab.balanceKobo > 0 ? splitEqually(tab.balanceKobo, count) : [];
  // The same shares the waiter's tablet shows: what's left, among the payers who haven't paid yet.
  const requestedAmounts = tab.splitAmounts ?? [];
  const firstPayer = (tab.splitCount ?? 1) - requestedAmounts.length + 1;
  const canPay = tab.balanceKobo > 0 && !tab.awaitingConfirmation && tab.allServed;

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) => {
    setError(null);
    start(async () => {
      const res = await fn();
      if (!res.ok) setError(res.message ?? "Something went wrong. Please try again.");
      else {
        after?.();
        onChanged();
      }
    });
  };

  return (
    <div className="flex flex-col">
      <div className="px-5 pb-3 pt-5">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line-strong" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight">{tab.type === "shared" ? "Table's bill" : "Your bill"}</h2>
            <p className="mt-0.5 text-sm text-muted">
              Table {tableNumber} · {tab.type === "shared" ? (tab.others.length ? `with ${tab.others.join(", ")}` : "shared with your table") : "private"}
            </p>
          </div>
          {!settled && (
            <span className="flex items-center gap-1.5 rounded-lg bg-raised px-2.5 py-1 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Live
            </span>
          )}
        </div>
      </div>

      {settled && (
        <div className="mx-5 mb-2 rounded-xl bg-ok/12 px-4 py-3.5">
          <div className="font-semibold text-ok">All paid. Thank you, {tab.me.name}.</div>
          <p className="mt-0.5 text-sm text-muted">Your receipt is below. Ask your waiter if you&apos;d like a printed copy.</p>
        </div>
      )}

      {tab.billRequested && !settled && (
        <div className="mx-5 mb-2 rounded-xl bg-gold-soft px-4 py-3.5">
          <div className="font-semibold text-gold">Your waiter is bringing the card machine</div>
          {requestedAmounts.length > 1 ? (
            <ul className="tnum mt-1.5 space-y-0.5 text-sm">
              {requestedAmounts.map((a, i) => (
                <li key={i} className="flex justify-between">
                  <span className="text-muted">Payer {firstPayer + i}</span>
                  <span>{formatNaira(a)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="tnum mt-0.5 text-sm text-muted">To pay: {formatNaira(tab.balanceKobo)}</p>
          )}
        </div>
      )}

      <div className="px-5">
        {tab.orders.length === 0 && <p className="py-6 text-center text-muted">No orders yet. Your items show up here as soon as you send them.</p>}
        {tab.orders.map((order) => (
          <section key={order.id} className="border-t border-line py-3 first:border-t-0">
            <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
              <span className="tnum">
                Order #{order.number} · {timeFmt.format(new Date(order.createdAt))}
              </span>
              <OrderStatusLabel status={order.status} reason={order.rejectedReason} />
            </div>
            <ul className="flex flex-col">
              {order.lines.map((line) => (
                <Line
                  key={line.id}
                  line={line}
                  shared={tab.type === "shared"}
                  busy={pending}
                  onRemove={() => {
                    setError(null);
                    setConfirmRemove(line);
                  }}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>

      {tab.subtotalKobo > 0 && (
        <div className="tnum mx-5 mt-2 space-y-1.5 border-t border-line pt-3">
          <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
          <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
          <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
          <div className="flex justify-between pt-0.5 font-semibold">
            <span>Total</span>
            <span>{formatNaira(tab.totalKobo)}</span>
          </div>
        </div>
      )}

      {tab.payments.length > 0 && (
        <div className="mx-5 mt-3 border-t border-line pt-3">
          <h3 className="text-xs font-medium uppercase tracking-wide text-subtle">Payments</h3>
          <ul className="mt-1.5 space-y-1 text-sm">
            {tab.payments.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span className="text-muted">
                  {p.payer ?? "Paid"} · {p.method ?? "card"} · <span className="tnum">{p.reference}</span>
                </span>
                <span className="tnum">{formatNaira(p.amountKobo)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="sticky bottom-0 mt-3 flex flex-col gap-3 border-t border-line bg-surface/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur">
        <div className="tnum flex items-baseline justify-between">
          <span className="text-muted">
            {tab.paidKobo > 0 ? "Left to pay" : "Total"}
            <span className="ml-1.5 text-xs text-subtle">incl. service fee and tax</span>
          </span>
          <span className="text-2xl font-semibold">{formatNaira(Math.max(0, tab.balanceKobo))}</span>
        </div>

        {error && <p className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}

        {settled ? (
          <Button size="lg" block onClick={() => run(() => startTab({ token, type: tab.type }), onOrderMore)} disabled={pending}>
            Start a new order
          </Button>
        ) : paying ? (
          <div className="flex flex-col gap-3">
            {tab.type === "shared" ? (
              <div className="grid grid-cols-2 gap-2">
                <Mode active={mode === "one"} onClick={() => setMode("one")} title="One person pays" />
                <Mode
                  active={mode === "split"}
                  onClick={() => {
                    setMode("split");
                    setPayers((p) => Math.max(2, p));
                  }}
                  title="Split equally"
                />
              </div>
            ) : (
              <p className="text-sm text-muted">This is your own tab, so you pay for your orders only.</p>
            )}
            {mode === "split" && tab.type === "shared" && (
              <div className="flex items-center justify-between rounded-xl bg-raised px-4 py-3">
                <span className="text-sm">How many people?</span>
                <Stepper value={payers} onChange={setPayers} min={2} max={30} label="Number of payers" />
              </div>
            )}
            {amounts.length > 1 && (
              <p className="tnum text-sm text-muted">
                {amounts.length} payers · {formatNaira(amounts[0])} each
                {amounts[amounts.length - 1] !== amounts[0] && ` (last pays ${formatNaira(amounts[amounts.length - 1])})`}
              </p>
            )}
            <div className="flex gap-2.5">
              <Button variant="secondary" size="lg" onClick={() => setPaying(false)} className="w-14 shrink-0 px-0" aria-label="Back">
                <IconArrowLeft className="h-5 w-5" />
              </Button>
              <Button size="lg" block disabled={pending} onClick={() => run(() => requestBill({ token, payers: count }), () => setPaying(false))}>
                {pending ? "Calling your waiter…" : "Call waiter to pay"}
              </Button>
            </div>
            <p className="text-center text-xs text-subtle">Your waiter brings the card machine. Card, transfer or USSD.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <Button
              size="lg"
              block
              disabled={!canPay}
              onClick={() => setPaying(true)}
            >
              {tab.billRequested ? "Change how we pay" : "Ready to pay"}
            </Button>
            {tab.awaitingConfirmation ? (
              <p className="-mt-1 text-center text-xs text-subtle">You can order more and pay once your waiter confirms your first order.</p>
            ) : (
              tab.balanceKobo > 0 &&
              !tab.allServed && <p className="-mt-1 text-center text-xs text-subtle">You can pay once everything you&apos;ve ordered has been served.</p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <Button variant="secondary" size="md" onClick={onHelp} disabled={tab.helpPending}>
                {tab.helpPending ? "Waiter is on the way" : "Call table waiter"}
              </Button>
              <Button variant="tint" size="md" onClick={onOrderMore} disabled={tab.awaitingConfirmation}>
                Order more
              </Button>
            </div>
            {tab.type === "shared" && (
              <button
                type="button"
                className="min-h-11 text-sm text-muted underline-offset-4 active:underline"
                onClick={() => setAskPrivate(true)}
                disabled={pending}
              >
                Start my own tab instead
              </button>
            )}
          </div>
        )}
      </div>

      {confirmRemove && (
        <div className="fixed inset-0 z-[65] flex animate-fade items-end justify-center bg-black/70 p-4 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="remove-title">
          <div className="w-full max-w-[26rem] animate-rise rounded-xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <h3 id="remove-title" className="text-lg font-semibold tracking-tight">
              Remove this item?
            </h3>
            <div className="mt-3 flex items-baseline gap-3 rounded-lg bg-raised px-3 py-2.5">
              <span className="tnum text-muted">{confirmRemove.quantity}×</span>
              <span className="min-w-0 flex-1 font-medium">{confirmRemove.name}</span>
              <span className="tnum text-sm">{formatNaira(confirmRemove.unitPriceKobo * confirmRemove.quantity)}</span>
            </div>
            <p className="mt-3 text-sm text-muted">It comes off the bill and won&apos;t be made. To have it again, add it to a new order.</p>
            {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
            <div className="mt-5 flex flex-col gap-2">
              <Button
                variant="danger"
                size="lg"
                block
                disabled={pending}
                onClick={() => run(() => removeMyLine({ token, lineId: confirmRemove.id }), () => setConfirmRemove(null))}
              >
                {pending ? "Removing…" : "Remove item"}
              </Button>
              <Button variant="secondary" size="lg" block onClick={() => setConfirmRemove(null)}>
                Keep it
              </Button>
            </div>
          </div>
        </div>
      )}

      {askPrivate && (
        <div className="fixed inset-0 z-[65] flex animate-fade items-end justify-center bg-black/70 p-4 sm:items-center" role="alertdialog" aria-modal="true" aria-labelledby="private-title">
          <div className="w-full max-w-[26rem] animate-rise rounded-xl border border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
            <h3 id="private-title" className="text-lg font-semibold tracking-tight">
              Start your own tab?
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>Anything you order from now on goes on <span className="font-semibold">your own bill</span>, and you pay for it yourself.</span>
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>
                  What&apos;s already been ordered <span className="font-semibold">stays on the table&apos;s tab</span>
                  {tab.balanceKobo > 0 && <span className="tnum"> ({formatNaira(tab.balanceKobo)} so far)</span>}, to be paid with the table.
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                <span>You&apos;ll only see your own tab after this.</span>
              </li>
            </ul>
            <div className="mt-5 flex flex-col gap-2">
              <Button
                size="lg"
                block
                disabled={pending}
                onClick={() => run(() => startTab({ token, type: "private" }), () => setAskPrivate(false))}
              >
                {pending ? "Starting your tab…" : "Start my own tab"}
              </Button>
              <Button variant="ghost" size="lg" block onClick={() => setAskPrivate(false)}>
                Stay on the table&apos;s tab
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

function Line({ line, shared, busy, onRemove }: { line: TabLine; shared: boolean; busy: boolean; onRemove: () => void }) {
  const gone = line.status === "removed" || line.status === "voided";
  return (
    <li className={cn("py-2", gone && "opacity-45")}>
      <div className="flex items-start gap-3">
        <span className="tnum w-6 shrink-0 text-muted">{line.quantity}×</span>
        <div className="min-w-0 flex-1">
          <div className={cn("font-medium leading-snug", gone && "line-through")}>{line.name}</div>
          {line.options.length > 0 && <div className="text-xs text-muted">{line.options.join(" · ")}</div>}
          {line.notes && <div className="text-xs text-muted">Note: {line.notes}</div>}
          <div className="mt-1 flex min-h-6 flex-wrap items-center gap-1.5 text-xs">
            <span className={cn("rounded-md px-1.5 py-0.5", LINE_TONE[line.status] ?? "bg-raised text-muted")}>{LINE_LABEL[line.status]}</span>
            {line.voidPending && <span className="rounded-md bg-raised px-1.5 py-0.5 text-muted">Removal pending</span>}
            {shared && <span className="text-subtle">{line.mine ? "You" : line.placedBy}</span>}
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end">
          <span className={cn("tnum text-sm", gone && "line-through")}>{formatNaira(line.unitPriceKobo * line.quantity)}</span>
          {line.removable && (
            <button type="button" onClick={onRemove} disabled={busy} className="-mr-2 mt-0.5 h-11 rounded-lg px-2 text-sm text-muted active:bg-raised">
              Remove
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

function OrderStatusLabel({ status, reason }: { status: TabView["orders"][number]["status"]; reason: string | null }) {
  if (status === "awaiting_confirmation") return <span className="text-gold">Waiting for your waiter to confirm</span>;
  if (status === "rejected") return <span className="text-bad">Not accepted{reason ? `: ${reason}` : ""}</span>;
  if (status === "cancelled") return <span>Cancelled</span>;
  if (status === "completed") return <span>Done</span>;
  return <span>Sent to the bar and kitchen</span>;
}

function Mode({ active, onClick, title }: { active: boolean; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("min-h-12 rounded-xl border px-3 text-sm font-semibold transition", active ? "border-gold bg-gold-soft text-gold" : "border-transparent bg-raised")}
    >
      {title}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm text-muted">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
