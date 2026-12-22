"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { LINE_LABEL, LINE_TONE, since, timeOf } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import type { FloorLine, FloorOrder, FloorTab, FloorTable } from "@/lib/data/staff";
import { describeSplit, formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu } from "@/lib/types";
import { closeTable, confirmOrder, openTable, serveLines } from "../actions";
import { PayDialog, RejectDialog, VoidRequestDialog } from "./dialogs";
import { OrderPad } from "./order-pad";
import type { PanelIntent } from "./waiter-app";

const pct = (bps: number) => `${(bps / 100).toLocaleString("en-NG", { maximumFractionDigits: 2 })}%`;

/** W-01, W-02, W-05, W-06, W-08: one table's tabs, orders and everything the waiter can do with them. */
export function TablePanel({ table, intent, menu, onClose }: { table: FloorTable; intent: PanelIntent; menu: Menu; onClose: () => void }) {
  const now = useNow(30_000);
  const { run, pending, error } = useRun();
  const [ordering, setOrdering] = useState(intent.mode === "order");
  const [payTabId, setPayTabId] = useState<string | null>(() => {
    if (intent.mode !== "pay") return null;
    return intent.tabId ?? table.tabs.find((t) => t.billRequested)?.id ?? table.tabs.find((t) => t.balanceKobo > 0)?.id ?? null;
  });
  const [reject, setReject] = useState<FloorOrder | null>(null);
  const [voidLine, setVoidLine] = useState<FloorLine | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !payTabId && !reject && !voidLine && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, payTabId, reject, voidLine]);

  const payTab = payTabId ? table.tabs.find((t) => t.id === payTabId) ?? null : null;
  const settled = table.tabs.every((t) => t.balanceKobo <= 0);

  return (
    <div className="fixed inset-0 z-50 flex animate-fade" role="dialog" aria-modal="true" aria-label={`Table ${table.number}`}>
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative ml-auto flex h-full w-full animate-rise flex-col border-line bg-surface shadow-2xl landscape:max-w-[44rem] landscape:border-l portrait:mt-auto portrait:h-[90dvh] portrait:rounded-t-xl portrait:border-t">
        <header className="flex items-center gap-4 border-b border-line px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-[30px] leading-[1.05]">
              Table <span className="tnum">{table.number}</span>
            </h2>
            <p className="text-sm text-muted">
              {table.section} · {table.assignedName ?? "Unassigned"}
              {table.openedAt && now ? ` · open ${since(table.openedAt, now)}` : ""}
            </p>
          </div>
          {!ordering && table.status !== "free" && (
            <Button variant="tint" onClick={() => setOrdering(true)}>
              Add order
            </Button>
          )}
          <Button variant="secondary" onClick={ordering ? () => setOrdering(false) : onClose}>
            {ordering ? "Back to table" : "Done"}
          </Button>
        </header>

        {ordering ? (
          <OrderPad table={table} menu={menu} initialTabId={intent.tabId} onSent={() => setOrdering(false)} />
        ) : (
          <div className="flex-1 overflow-y-auto px-6 py-5">
            {error && <p className="mb-4 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}

            {table.tabs.length === 0 ? (
              <div className="flex flex-col items-center gap-4 py-16 text-center">
                <p className="text-lg font-medium">This table is free.</p>
                <p className="max-w-sm text-muted">Guests usually open it by scanning the QR code. You can also open it and order for them.</p>
                <Button size="lg" disabled={pending} onClick={() => run(() => openTable({ tableId: table.id }), () => setOrdering(true))}>
                  Open table and order
                </Button>
              </div>
            ) : (
              <div className="flex flex-col gap-6">
                {table.tabs.map((tab) => (
                  <TabCard
                    key={tab.id}
                    tab={tab}
                    busy={pending}
                    onConfirm={(o) => run(() => confirmOrder({ orderId: o.id, accept: true }))}
                    onReject={setReject}
                    onServe={(ids) => run(() => serveLines({ lineIds: ids }))}
                    onVoid={setVoidLine}
                    onPay={() => setPayTabId(tab.id)}
                  />
                ))}
                <div className="flex items-center justify-between gap-4 border-t border-line pt-5">
                  <p className="text-sm text-muted">{settled ? "Everything is paid. Close the table when the guests leave." : "The table closes by itself once every tab is paid."}</p>
                  <Button variant="secondary" disabled={!settled || pending} onClick={() => run(() => closeTable({ tableId: table.id }), onClose)}>
                    Close table
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {payTab && <PayDialog tab={payTab} tableNumber={table.number} onClose={() => setPayTabId(null)} />}
      {reject && <RejectDialog order={reject} onClose={() => setReject(null)} />}
      {voidLine && <VoidRequestDialog line={voidLine} onClose={() => setVoidLine(null)} />}
    </div>
  );
}

type CardProps = {
  tab: FloorTab;
  busy: boolean;
  onConfirm: (o: FloorOrder) => void;
  onReject: (o: FloorOrder) => void;
  onServe: (lineIds: string[]) => void;
  onVoid: (l: FloorLine) => void;
  onPay: () => void;
};

function TabCard({ tab, busy, onConfirm, onReject, onServe, onVoid, onPay }: CardProps) {
  const waiting = tab.orders.filter((o) => o.status === "awaiting_confirmation");
  const rest = tab.orders.filter((o) => o.status !== "awaiting_confirmation");
  const ready = rest.filter((o) => o.status === "sent").flatMap((o) => o.lines.filter((l) => l.status === "ready").map((l) => l.id));
  // Everything on the tab has reached the guest: payment is the next step, so it becomes the gold main action.
  const onBill = rest.filter((o) => o.status === "sent" || o.status === "completed").flatMap((o) => o.lines.filter((l) => l.status !== "removed" && l.status !== "voided"));
  const allServed = onBill.length > 0 && onBill.every((l) => l.status === "served" || l.status === "collected");

  return (
    <section className="rounded-xl bg-raised">
      <div className="flex items-start justify-between gap-3 px-5 pt-4">
        <div>
          <h3 className="text-lg font-semibold tracking-tight">{tab.type === "shared" ? "Table's bill" : `Own tab · ${tab.guests[0] ?? "Guest"}`}</h3>
          <p className="text-sm text-muted">{tab.guests.length ? tab.guests.join(", ") : "Opened by the waiter"}</p>
        </div>
        {tab.billRequested && <Pill tone="warn">Bill requested</Pill>}
      </div>

      {waiting.map((o) => (
        <div key={o.id} className="mx-5 mt-4 rounded-xl bg-warn/10 p-4 ring-1 ring-warn/40">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="font-semibold text-warn">First order #{o.number} is waiting for you</span>
            <span className="tnum text-muted">{timeOf(o.createdAt)}</span>
          </div>
          <ul className="space-y-1.5">
            {o.lines.filter((l) => l.status !== "removed").map((l) => (
              <LineRow key={l.id} line={l} shared={tab.type === "shared"} />
            ))}
          </ul>
          <div className="mt-4 grid grid-cols-[auto_1fr] gap-2.5">
            <Button variant="secondary" className="bg-white/10 hover:bg-white/15" disabled={busy} onClick={() => onReject(o)}>
              Reject
            </Button>
            <Button disabled={busy} onClick={() => onConfirm(o)}>
              Confirm and send
            </Button>
          </div>
        </div>
      ))}

      <div className="px-5 pb-2">
        {rest.map((o) => (
          <div key={o.id} className="border-t border-line py-3 first:border-t-0">
            <div className="mb-1.5 flex items-baseline justify-between text-sm text-muted">
              <span className="tnum">
                #{o.number} · {timeOf(o.createdAt)}
                {o.channel === "waiter" ? " · by waiter" : ""}
              </span>
              <span>{o.status === "rejected" ? `Rejected${o.rejectedReason ? `: ${o.rejectedReason}` : ""}` : o.status === "completed" ? "Done" : o.status === "cancelled" ? "Cancelled" : "Sent"}</span>
            </div>
            <ul className="space-y-1">
              {o.lines.map((l) => (
                <LineRow
                  key={l.id}
                  line={l}
                  shared={tab.type === "shared"}
                  actions={
                    (o.status === "sent" || o.status === "completed") && (
                      <>
                        {l.status === "ready" && (
                          <Button size="sm" variant="ok" disabled={busy} onClick={() => onServe([l.id])}>
                            Served
                          </Button>
                        )}
                        {/* Once sent, taking an item off always needs a manager: a void, never a plain remove. */}
                        {(l.status === "sent" || l.status === "preparing" || l.status === "ready" || l.status === "served") &&
                          (l.voidPending ? (
                            <span className="px-2 text-sm text-muted">Void pending</span>
                          ) : (
                            <Button size="sm" variant="ghost" disabled={busy} onClick={() => onVoid(l)}>
                              Void
                            </Button>
                          ))}
                      </>
                    )
                  }
                />
              ))}
            </ul>
          </div>
        ))}
      </div>

      {ready.length > 1 && (
        <div className="px-5 pb-3">
          <Button variant="ok" block disabled={busy} onClick={() => onServe(ready)}>
            Served · all ready ({ready.length})
          </Button>
        </div>
      )}

      {tab.subtotalKobo > 0 && (
        <div className="tnum mx-5 space-y-1 border-t border-line py-3 text-sm">
          <Row label="Subtotal" value={formatNaira(tab.subtotalKobo)} />
          <Row label={`Service fee (${pct(tab.serviceFeeBps)})`} value={formatNaira(tab.serviceFeeKobo)} />
          <Row label={`Consumption tax (${pct(tab.consumptionTaxBps)})`} value={formatNaira(tab.consumptionTaxKobo)} />
          <Row label="Total" value={formatNaira(tab.totalKobo)} strong />
          {tab.payments.map((p) => (
            <Row key={p.id} label={`Paid · ${p.method ?? "card"} · ${p.reference}`} value={`− ${formatNaira(p.amountKobo)}`} />
          ))}
        </div>
      )}

      <div className="flex items-center gap-4 border-t border-line px-5 py-4">
        <div className="flex-1">
          <div className="text-sm text-muted">{tab.paidKobo > 0 ? "Left to pay" : "Balance"}</div>
          <div className="tnum text-2xl font-semibold">{formatNaira(Math.max(0, tab.balanceKobo))}</div>
          {tab.splitAmounts && <div className="tnum text-sm text-muted">Collect {describeSplit(tab.splitAmounts, tab.splitPaidCount + 1)}</div>}
          {tab.balanceKobo > 0 && !allServed && <div className="text-sm text-muted">Serve everything on this bill before taking payment.</div>}
        </div>
        {/* A bill is paid only once everything on it is served (agreed 10 Dec); the database enforces it too. */}
        <Button size="lg" variant={allServed ? "primary" : "tint"} disabled={tab.balanceKobo <= 0 || waiting.length > 0 || !allServed} onClick={onPay}>
          Take payment
        </Button>
      </div>
    </section>
  );
}

function LineRow({ line, shared, actions }: { line: FloorLine; shared: boolean; actions?: React.ReactNode }) {
  const gone = line.status === "removed" || line.status === "voided";
  return (
    <li className={cn("flex items-start gap-3 py-1", gone && "opacity-45")}>
      <span className="tnum w-7 shrink-0 text-muted">{line.quantity}×</span>
      <div className="min-w-0 flex-1">
        <div className={cn("font-medium leading-snug", gone && "line-through")}>{line.name}</div>
        {line.options.length > 0 && <div className="text-sm text-muted">{line.options.join(" · ")}</div>}
        {line.notes && <div className="text-sm text-warn">Note: {line.notes}</div>}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-sm">
          <span className={cn("rounded-md px-1.5 py-0.5", LINE_TONE[line.status])}>{LINE_LABEL[line.status]}</span>
          <span className="text-subtle">{line.station === "bar" ? "Bar" : "Kitchen"}</span>
          {shared && <span className="text-subtle">· {line.placedBy}</span>}
        </div>
      </div>
      <span className={cn("tnum shrink-0 pt-0.5 text-sm", gone && "line-through")}>{formatNaira(line.unitPriceKobo * line.quantity)}</span>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </li>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex justify-between gap-4", strong ? "pt-1 font-semibold" : "text-muted")}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
