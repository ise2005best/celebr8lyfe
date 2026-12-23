"use client";

import { useState } from "react";
import { IconBack } from "@/components/ui/icons";
import { Modal } from "@/components/staff/modal";
import { hhmm } from "@/components/staff/format";
import { useRun } from "@/components/staff/use-run";
import type { FloorLine, FloorOrder, FloorTab, PendingVoid, UnpaidKioskOrder } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { confirmOrder, decideVoid, markKioskPaid, requestVoid } from "../actions";
import { ActionButton, Actions, Choice, ErrorNote, Label, fieldClass, lineState, tabLabel } from "./ui";
import type { Me } from "./waiter-app";

// The v2 dialog (Figma, 22 Dec): 22 px corners, 26 px padding, a gold eyebrow and a serif title.
const DIALOG = "rounded-[22px] p-[26px]";
// For dialogs that lay out their own heading.
const NO_TITLE = "[&>h2]:hidden [&>h2+div]:mt-0";

const TURN_DOWN_REASONS = ["Item not available tonight", "Kitchen closed", "Table is reserved", "Guest asked to change it", "Other"];

/** W-02 (v2 Figma "Turn down order"): a reason the guest sees on their phone, and an optional note. */
export function TurnDownDialog({ order, tableNumber, guest, onClose }: { order: FloorOrder; tableNumber: number; guest: string | null; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [reason, setReason] = useState(TURN_DOWN_REASONS[0]);
  const [note, setNote] = useState("");
  const n = note.trim();
  const said = reason === "Other" ? n || "Please speak to your waiter." : n ? `${reason}. ${n}` : reason;

  return (
    <Modal title="Turn down this order?" onClose={onClose} className={cn(DIALOG, NO_TITLE, "max-w-[600px]")}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-gold">— Table {tableNumber} · first order</p>
      <h2 className="mt-2 font-display text-[30px] leading-[1.45] tracking-[-0.01em]">Turn down this order?</h2>
      <p className="mt-1.5 text-sm text-muted">{guest ?? "The guest"} sees your reason on their phone. Nothing is added to the bill.</p>
      <Label className="mt-4">Reason</Label>
      <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Reason">
        {TURN_DOWN_REASONS.map((r) => (
          <Choice key={r} on={reason === r} onClick={() => setReason(r)}>
            {r}
          </Choice>
        ))}
      </div>
      <label className="mt-3.5 block">
        <Label>Note for the guest{reason === "Other" ? "" : " (optional)"}</Label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 200))}
          rows={2}
          placeholder="e.g. The Old Fashioned has just finished. Ask me for something similar."
          className={cn(fieldClass, "mt-1.5 min-h-20 resize-none py-3.5")}
        />
      </label>
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <div className="mt-5">
        <Actions cols="grid-cols-[3fr_4fr]">
          <ActionButton onClick={onClose}>Keep order</ActionButton>
          <ActionButton primary disabled={pending} onClick={() => run(() => confirmOrder({ orderId: order.id, accept: false, reason: said }), onClose)}>
            Turn down order
          </ActionButton>
        </Actions>
      </div>
    </Modal>
  );
}

const VOID_REASONS = ["Wrong item", "Guest changed mind", "Quality issue", "Ordered twice", "Other"];

/**
 * W-08 (v2 Figma "Request void + manager PIN"): the item, a reason and a note for the manager, then Send to manager.
 * A manager standing by can approve it there and then with their PIN (or straight away when they're signed in).
 * It stays on the bill until approved; an approved void puts the ingredients back in stock.
 */
export function VoidRequestDialog({ me, line, tab, tableNumber, onClose }: { me: Me; line: FloorLine; tab: FloorTab; tableNumber: number; onClose: () => void }) {
  const { run, pending, error, setError } = useRun();
  const [reason, setReason] = useState("Quality issue");
  const [note, setNote] = useState("");
  const [pin, setPin] = useState("");
  // Once sent, the void exists: a wrong PIN tries the approval again, never a second request.
  const [voidId, setVoidId] = useState<string | null>(null);
  const n = note.trim();
  const why = reason === "Other" ? n || "Other" : n ? `${reason}: ${n}` : reason;
  const state = lineState(line, false).label.toLowerCase();

  // After a wrong PIN the request already exists and waits for the manager: sending it again would be refused.
  const send = () => (voidId ? onClose() : run(() => requestVoid({ lineId: line.id, reason: why }), onClose));
  const approve = (managerPin?: string) =>
    run(async () => {
      let id = voidId;
      if (!id) {
        const req = await requestVoid({ lineId: line.id, reason: why });
        if (!req.ok) return req;
        id = req.data;
        setVoidId(id);
      }
      return decideVoid({ voidId: id, approve: true, managerPin });
    }, onClose);

  const press = (d: string) => {
    if (pending || pin.length >= 4) return;
    const next = pin + d;
    setError(null);
    setPin(next);
    if (next.length === 4) {
      approve(next);
      setPin("");
    }
  };

  return (
    <Modal title="Remove an item" onClose={onClose} className={cn(DIALOG, NO_TITLE, "max-w-[940px]")}>
      <div className="grid gap-[26px] landscape:grid-cols-[1.3fr_1fr]">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-gold">— Table {tableNumber} · request a void</p>
          <h2 className="mt-2 font-display text-[30px] leading-[1.45] tracking-[-0.01em]">Remove an item</h2>
          <div className="mt-3.5 flex items-center gap-3 rounded-[14px] bg-raised p-3.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold">
                {line.name} ×{line.quantity}
              </p>
              <p className="text-sm text-muted">
                {line.placedBy} · {tabLabel(tab)} · {state}
              </p>
            </div>
            <span className="tnum text-sm font-bold">{formatNaira(line.unitPriceKobo * line.quantity)}</span>
          </div>
          <Label className="mt-4">Reason (saved with the void)</Label>
          <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Reason">
            {VOID_REASONS.map((r) => (
              <Choice key={r} on={reason === r} onClick={() => setReason(r)}>
                {r}
              </Choice>
            ))}
          </div>
          <label className="mt-3.5 block">
            <Label>Note for the manager</Label>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value.slice(0, 200))}
              rows={2}
              placeholder="e.g. Guest says it's too sweet. Bar will remake it."
              className={cn(fieldClass, "mt-1.5 min-h-[68px] resize-none py-3.5")}
            />
          </label>
          <p className="mt-2.5 text-sm text-muted">It stays on the bill until a manager approves. Approved voids put the ingredients back in stock.</p>
          {error && (
            <div className="mt-3">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          <div className="mt-[18px]">
            <Actions>
              <ActionButton onClick={onClose}>Cancel</ActionButton>
              <ActionButton primary disabled={pending || voidId !== null} onClick={send}>
                {voidId ? "Sent to the manager" : "Send to manager"}
              </ActionButton>
            </Actions>
          </div>
        </div>

        <div className="border-line portrait:border-t portrait:pt-[18px] landscape:border-l landscape:pl-[26px]">
          <p className="text-base font-bold">Manager here?</p>
          {me.role === "manager" ? (
            <>
              <p className="mt-0.5 text-sm text-muted">You&apos;re signed in as the manager: approve it now.</p>
              <ActionButton primary className="mt-3.5 w-full" disabled={pending} onClick={() => approve()}>
                Approve and remove from bill
              </ActionButton>
            </>
          ) : (
            <>
              <p className="mt-0.5 text-sm text-muted">Approve now with a manager PIN.</p>
              <PinDots filled={pin.length} />
              <PinPad onDigit={press} onDelete={() => setPin((p) => p.slice(0, -1))} />
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

function PinDots({ filled }: { filled: number }) {
  return (
    <div className="my-3.5 flex justify-center gap-4" role="img" aria-label={`${filled} of 4 digits`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={cn("size-4 rounded-full", i < filled ? "bg-gold" : "border-2 border-[#5a5446]")} />
      ))}
    </div>
  );
}

/** The Figma's PIN pad: 56 px keys with 16 px corners; Delete is gold. */
function PinPad({ onDigit, onDelete }: { onDigit: (d: string) => void; onDelete: () => void }) {
  const key = "flex h-14 select-none items-center justify-center rounded-2xl bg-overlay text-xl font-medium text-[#e8e4da] active:opacity-75";
  return (
    <div className="grid grid-cols-3 gap-3">
      {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
        <button key={d} type="button" className={key} onClick={() => onDigit(d)}>
          {d}
        </button>
      ))}
      <span />
      <button type="button" className={key} onClick={() => onDigit("0")}>
        0
      </button>
      <button type="button" aria-label="Delete" className={cn(key, "bg-gold-soft text-gold")} onClick={onDelete}>
        <IconBack className="size-[26px]" />
      </button>
    </div>
  );
}

/** W-08: the manager approves or declines a void from the alerts, signed in or with their PIN on this tablet. */
export function VoidDecisionDialog({ me, row, approve, onClose }: { me: Me; row: PendingVoid; approve: boolean; onClose: () => void }) {
  const { run, pending, error, setError } = useRun();
  const [pin, setPin] = useState("");
  const needsPin = me.role !== "manager";
  const submit = (managerPin?: string) => run(() => decideVoid({ voidId: row.id, approve, managerPin }), onClose);

  return (
    <Modal title={approve ? "Approve void" : "Decline void"} onClose={onClose} className={cn(DIALOG, NO_TITLE, "max-w-[480px]")}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-gold">
        — {row.tableNumber ? `Table ${row.tableNumber}` : "Void"} · {row.requestedBy ?? "waiter"}
      </p>
      <h2 className="mt-2 font-display text-[30px] leading-[1.45] tracking-[-0.01em]">{approve ? "Approve void" : "Decline void"}</h2>
      <div className="mt-3.5 flex items-center gap-3 rounded-[14px] bg-raised p-3.5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold">
            {row.itemName} ×{row.quantity}
          </p>
          <p className="text-sm text-muted">{row.reason}</p>
        </div>
        <span className="tnum text-sm font-bold">{formatNaira(row.amountKobo)}</span>
      </div>
      {needsPin ? (
        <>
          <p className="mt-4 text-center text-sm text-muted">Manager PIN</p>
          <PinDots filled={pin.length} />
          {error && <p className="mb-3 text-center text-sm text-[#f28b80]">{error}</p>}
          <PinPad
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
            onDelete={() => setPin((p) => p.slice(0, -1))}
          />
          <ActionButton className="mt-3 w-full" onClick={onClose}>
            Cancel
          </ActionButton>
        </>
      ) : (
        <>
          {error && (
            <div className="mt-3">
              <ErrorNote>{error}</ErrorNote>
            </div>
          )}
          <div className="mt-5">
            <Actions>
              <ActionButton onClick={onClose}>Cancel</ActionButton>
              <ActionButton primary={approve} danger={!approve} disabled={pending} onClick={() => submit()}>
                {approve ? "Approve and remove from bill" : "Decline"}
              </ActionButton>
            </Actions>
          </div>
        </>
      )}
    </Modal>
  );
}

type Method = "card" | "transfer";
export type KioskPayOrder = Omit<UnpaidKioskOrder, "items" | "state"> & { items?: string[] };

/**
 * W-07 (v2 Figma "Unpaid Kiosk"): a pay-at-the-bar kiosk order, paid in full on the POS. The Figma's card under the
 * list, as a dialog (user, 22 Dec: actions open over the page). Also used by the bar.
 */
export function KioskPayDialog({ order, screen, onClose }: { order: KioskPayOrder; screen: "waiter" | "bar"; onClose: () => void }) {
  const { run, pending, error } = useRun();
  const [method, setMethod] = useState<Method>("card");
  const [reference, setReference] = useState("");
  return (
    <Modal title={`Kiosk #${order.number}`} onClose={onClose} className={cn(DIALOG, NO_TITLE, "max-w-[640px]")}>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-gold">
        — Order #{order.number}
        {order.guestName ? ` · ${order.guestName}` : ""}
      </p>
      <p className="tnum mt-2.5 text-[52px] font-bold leading-[1.45]">{formatNaira(order.totalKobo)}</p>
      <p className="mt-1 text-sm text-muted">No service charge on pay-at-the-bar orders. Key this into the POS, then enter its reference.</p>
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
      {error && (
        <div className="mt-3">
          <ErrorNote>{error}</ErrorNote>
        </div>
      )}
      <div className="mt-3.5">
        <Actions>
          <ActionButton onClick={onClose}>Cancel</ActionButton>
          <ActionButton primary disabled={pending || !reference.trim()} onClick={() => run(() => markKioskPaid({ orderId: order.orderId, reference, method, screen }), onClose)}>
            {pending ? "Saving…" : "Paid"}
          </ActionButton>
        </Actions>
      </div>
      <p className="mt-[18px] border-t border-line pt-3 text-sm text-muted">
        {[order.items?.join(", "), formatNaira(order.totalKobo), `sent from the kiosk at ${hhmm(order.createdAt)}`].filter(Boolean).join(" · ")}
      </p>
    </Modal>
  );
}
