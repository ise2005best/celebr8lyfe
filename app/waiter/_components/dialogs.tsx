"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Keypad } from "@/components/ui/keypad";
import { Modal } from "@/components/staff/modal";
import { useRun } from "@/components/staff/use-run";
import type { FloorLine, FloorOrder, FloorTab, PendingVoid, UnpaidKioskOrder } from "@/lib/data/staff";
import { describeSplit, formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { confirmOrder, decideVoid, markKioskPaid, requestVoid, takeTabPayment } from "../actions";
import type { Me } from "./waiter-app";

type Method = "card" | "transfer" | "ussd";
const METHODS: { id: Method; label: string }[] = [
  { id: "card", label: "Card" },
  { id: "transfer", label: "Transfer" },
  { id: "ussd", label: "USSD" },
];

function PosFields({ method, setMethod, reference, setReference }: { method: Method; setMethod: (m: Method) => void; reference: string; setReference: (r: string) => void }) {
  return (
    <>
      <div className="mt-5 text-sm font-medium text-muted">Paid by</div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setMethod(m.id)}
            aria-pressed={method === m.id}
            className={cn("min-h-12 rounded-xl text-sm font-semibold", method === m.id ? "bg-gold text-black" : "bg-raised")}
          >
            {m.label}
          </button>
        ))}
      </div>
      <label className="mt-5 block">
        <span className="text-sm font-medium text-muted">POS reference (from the slip)</span>
        <input
          value={reference}
          onChange={(e) => setReference(e.target.value.toUpperCase().slice(0, 60))}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="e.g. 004512"
          className="tnum mt-1.5 h-13 w-full rounded-xl border border-transparent bg-raised px-4 text-lg outline-none placeholder:text-subtle focus:border-gold/60"
        />
      </label>
    </>
  );
}

/** W-06: show the amount large; staff key it into the POS, then confirm with the POS reference. */
export function PayDialog({ tab, tableNumber, onClose }: { tab: FloorTab; tableNumber: number; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const options = [
    { label: "Full balance", kobo: tab.balanceKobo },
    ...(tab.splitAmounts ?? []).filter((a, i, all) => all.indexOf(a) === i).map((a) => ({ label: "One share", kobo: a })),
  ];
  const suggested = tab.splitAmounts?.[0] ?? tab.balanceKobo;
  const [amountKobo, setAmountKobo] = useState(suggested);
  const [custom, setCustom] = useState(false);
  // The bill can change while this is open (a payment just landed, the tablet refreshed): follow it, unless the
  // waiter typed their own amount.
  const [seen, setSeen] = useState(suggested);
  if (suggested !== seen) {
    setSeen(suggested);
    if (!custom) setAmountKobo(suggested);
  }
  const [method, setMethod] = useState<Method>("card");
  const [reference, setReference] = useState("");
  const tooMuch = amountKobo > tab.balanceKobo;
  // Each payment on a bill has its own POS slip (22 Dec): a reference already on this bill is refused here, and by
  // the database (duplicate_pos_reference).
  const norm = (r: string) => r.replace(/\s/g, "").toUpperCase();
  const usedRef = Boolean(reference.trim()) && tab.payments.some((p) => norm(p.reference) === norm(reference));

  return (
    <Modal title={`Take payment · Table ${tableNumber}`} onClose={onClose} className="max-w-xl">
      <div className="rounded-xl bg-raised px-5 py-4 text-center">
        <div className="text-sm text-muted">Key this into the POS</div>
        <div className="tnum mt-1 text-5xl font-semibold tracking-tight">{formatNaira(amountKobo)}</div>
        <div className="tnum mt-1 text-sm text-muted">Balance {formatNaira(tab.balanceKobo)}</div>
      </div>

      {tab.splitAmounts && <p className="tnum mt-3 text-sm text-muted">Split equally: collect {describeSplit(tab.splitAmounts, tab.splitPaidCount + 1)}.</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={`${o.label}-${o.kobo}`}
            type="button"
            onClick={() => {
              setCustom(false);
              setAmountKobo(o.kobo);
            }}
            aria-pressed={!custom && amountKobo === o.kobo}
            className={cn("tnum min-h-11 rounded-xl px-4 text-sm font-semibold", !custom && amountKobo === o.kobo ? "bg-gold-soft text-gold" : "bg-raised")}
          >
            {o.label} · {formatNaira(o.kobo)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setCustom(true);
            setAmountKobo(0);
          }}
          aria-pressed={custom}
          className={cn("min-h-11 rounded-xl px-4 text-sm font-semibold", custom ? "bg-gold-soft text-gold" : "bg-raised")}
        >
          Other amount
        </button>
      </div>
      {custom && (
        <Keypad
          className="mt-3"
          keyClassName="aspect-[2.4] text-xl"
          onDigit={(d) => setAmountKobo((k) => Math.min(99_999_999_00, (Math.floor(k / 100) * 10 + Number(d)) * 100))}
          onBackspace={() => setAmountKobo((k) => Math.floor(k / 1000) * 100)}
          extra={{ label: "Clear", onPress: () => setAmountKobo(0) }}
        />
      )}

      <PosFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />
      {tooMuch && <p className="mt-3 text-sm text-bad">That&apos;s more than the balance.</p>}
      {usedRef && <p className="mt-3 text-sm text-bad">That POS reference is already on this bill. Enter the reference from this payment&apos;s slip.</p>}
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button
          size="lg"
          block
          disabled={pending || amountKobo <= 0 || tooMuch || usedRef || !reference.trim()}
          onClick={() => run(() => takeTabPayment({ tabId: tab.id, amountKobo, reference, method }), onClose)}
        >
          {pending ? "Saving…" : `Paid · ${formatNaira(amountKobo)}`}
        </Button>
      </div>
    </Modal>
  );
}

/** W-07: a pay-at-the-bar kiosk order, paid in full on the POS. */
export function KioskPayDialog({ order, screen, onClose }: { order: UnpaidKioskOrder; screen: "waiter" | "bar"; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [method, setMethod] = useState<Method>("card");
  const [reference, setReference] = useState("");
  return (
    <Modal title={`Kiosk #${order.number} · pay at the bar`} onClose={onClose}>
      <div className="rounded-xl bg-raised px-5 py-4 text-center">
        <div className="text-sm text-muted">
          {order.guestName ?? "Guest"} · {order.seat === "bar" ? "at the bar" : `Table ${order.seat}`}
        </div>
        <div className="tnum mt-1 text-5xl font-semibold tracking-tight">{formatNaira(order.totalKobo)}</div>
        <div className="mt-1 text-sm text-muted">No service charge on pay at the bar</div>
      </div>
      <PosFields method={method} setMethod={setMethod} reference={reference} setReference={setReference} />
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button size="lg" block disabled={pending || !reference.trim()} onClick={() => run(() => markKioskPaid({ orderId: order.orderId, reference, method, screen }), onClose)}>
          {pending ? "Saving…" : `Paid · ${formatNaira(order.totalKobo)}`}
        </Button>
      </div>
    </Modal>
  );
}

const REJECT_REASONS = ["Item out of stock", "Kitchen closing", "Wrong table", "Guest asked to cancel"];

/** W-02: reject a first order with a reason the guest sees. */
export function RejectDialog({ order, onClose }: { order: FloorOrder; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [reason, setReason] = useState(REJECT_REASONS[0]);
  return (
    <Modal title={`Reject order #${order.number}?`} onClose={onClose}>
      <p className="text-sm text-muted">The guest sees this reason on their bill, and nothing goes to the bar or kitchen.</p>
      <div className="mt-4 grid gap-2">
        {REJECT_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r} className={cn("min-h-12 rounded-xl px-4 text-left font-medium", reason === r ? "bg-gold-soft text-gold" : "bg-raised")}>
            {r}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" size="lg" block disabled={pending} onClick={() => run(() => confirmOrder({ orderId: order.id, accept: false, reason }), onClose)}>
          Reject order
        </Button>
      </div>
    </Modal>
  );
}

const VOID_REASONS = ["Spilled or dropped", "Made wrong", "Guest changed their mind", "Sent back", "Entered by mistake"];

/** W-08: ask the manager to void an item. It stays on the bill until approved. */
export function VoidRequestDialog({ line, onClose }: { line: FloorLine; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [reason, setReason] = useState(VOID_REASONS[0]);
  return (
    <Modal title="Request a void" onClose={onClose}>
      <p className="font-medium">
        {line.quantity} × {line.name} · <span className="tnum">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
      </p>
      <p className="mt-1 text-sm text-muted">It stays on the bill until a manager approves.</p>
      <div className="mt-4 grid gap-2">
        {VOID_REASONS.map((r) => (
          <button key={r} type="button" onClick={() => setReason(r)} aria-pressed={reason === r} className={cn("min-h-12 rounded-xl px-4 text-left font-medium", reason === r ? "bg-gold-soft text-gold" : "bg-raised")}>
            {r}
          </button>
        ))}
      </div>
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button size="lg" block disabled={pending} onClick={() => run(() => requestVoid({ lineId: line.id, reason }), onClose)}>
          Send to manager
        </Button>
      </div>
    </Modal>
  );
}

/** W-08: the manager approves or declines, signed in or with their PIN on this tablet. */
export function VoidDecisionDialog({ me, row, approve, onClose }: { me: Me; row: PendingVoid; approve: boolean; onClose: () => void }) {
  const { run, pending, error, setError } = useRun();
  const [pin, setPin] = useState("");
  const needsPin = me.role !== "manager";
  const submit = (managerPin?: string) =>
    run(() => decideVoid({ voidId: row.id, approve, managerPin }), onClose);

  return (
    <Modal title={approve ? "Approve void" : "Decline void"} onClose={onClose}>
      <p className="font-medium">
        {row.quantity} × {row.itemName} · <span className="tnum">{formatNaira(row.amountKobo)}</span>
      </p>
      <p className="mt-1 text-sm text-muted">
        {row.requestedBy ?? "Waiter"}: {row.reason}
      </p>
      {needsPin ? (
        <>
          <div className="mt-5 text-center text-sm text-muted">Manager PIN</div>
          <div className="my-3 flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className={cn("h-4 w-4 rounded-full", i < pin.length ? "bg-gold" : "bg-raised")} />
            ))}
          </div>
          {error && <p className="mb-3 text-center text-sm text-bad">{error}</p>}
          <Keypad
            keyClassName="aspect-[2.2] text-xl"
            onDigit={(d) => {
              if (pending || pin.length >= 4) return;
              const next = pin + d;
              setError(null);
              setPin(next);
              if (next.length === 4) {
                submit(next);
                setPin("");
              }
            }}
            onBackspace={() => setPin((p) => p.slice(0, -1))}
            extra={{ label: "Cancel", onPress: onClose }}
          />
        </>
      ) : (
        <>
          {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
          <div className="mt-5 flex gap-2.5">
            <Button variant="secondary" size="lg" onClick={onClose}>
              Cancel
            </Button>
            <Button size="lg" variant={approve ? "primary" : "danger"} block disabled={pending} onClick={() => submit()}>
              {approve ? "Approve and remove from bill" : "Decline"}
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
