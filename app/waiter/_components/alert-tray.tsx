"use client";

import type { ReactNode } from "react";
import { hhmm, since } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import { IconBag, IconBell, IconCalendar, IconCard, IconCheck, IconClock, IconLock, IconReceipt, IconX } from "@/components/ui/icons";
import type { FloorTable, PendingVoid, StaffAlert } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { acknowledgeAlert, servedFromAlert } from "../actions";
import type { Me } from "./waiter-app";

type Tone = "ok" | "warn" | "gold" | "neutral";

const KIND: Record<StaffAlert["type"], { title: string; tone: Tone; icon: ReactNode }> = {
  confirm_order: { title: "First order waiting", tone: "gold", icon: <IconClock /> },
  new_order: { title: "New order", tone: "gold", icon: <IconBag /> },
  preparing: { title: "Being prepared", tone: "neutral", icon: <IconClock /> },
  help: { title: "Calling you", tone: "warn", icon: <IconBell /> },
  bill_request: { title: "Bill requested", tone: "warn", icon: <IconReceipt /> },
  ready: { title: "Ready to serve", tone: "ok", icon: <IconCheck /> },
  unpaid_kiosk: { title: "Pay at the bar", tone: "warn", icon: <IconCard /> },
  void_request: { title: "Void declined", tone: "neutral", icon: <IconX /> },
  reservation: { title: "Booking", tone: "neutral", icon: <IconCalendar /> },
};

/** Booking alerts start with what happened ("New booking. Table 4 · 22:30 · …"): that's the card's title. */
const BOOKING = /^(New booking|Booking changed|Booking cancelled)\.\s*/;
const bookingTitle = (a: StaffAlert) => a.message.match(BOOKING)?.[1] ?? "Booking";
const bookingText = (a: StaffAlert) => a.message.replace(BOOKING, "");
/** A held table shows under Due now from 15 minutes before its booking until it's seated or released. */
const DUE_BEFORE_MS = 15 * 60_000;

const box: Record<Tone, string> = {
  ok: "bg-[#12291c] text-[#7fd3a0]",
  warn: "bg-[#2e2210] text-[#f2b65a]",
  gold: "bg-gold-soft text-gold",
  neutral: "bg-[#1f1d19] text-[#b4aea2]",
};

type Props = {
  me: Me;
  alerts: StaffAlert[];
  voids: PendingVoid[];
  onOpenTable: (tableId: string, mode?: "pay", tabId?: string) => void;
  onKioskPay: (orderId: string) => void;
  onDecideVoid: (voidId: string, approve: boolean) => void;
  /** Tables with a booking holding them (W-11): those due within 15 minutes show here, with Seat guests once the table
   * is free, or a note that the guests before are still there (busy night: the party waits, it isn't a no-show). */
  reserved: FloorTable[];
  onSeat: (reservationId: string) => void;
  seating: (reservationId: string) => boolean;
  /** The 30-second reminder chimes; arrivals always chime. */
  reminders: boolean;
  onToggleReminders: () => void;
};

/**
 * Most important first (user, 22 Dec): a table ready to pay, a table calling, a first order to confirm, a void to
 * approve, a new order, food or drinks ready to serve, a kiosk order to pay at the bar, then notes. Within each kind,
 * whoever has waited longest comes first. Being prepared sits under Earlier.
 */
const RANK: Record<StaffAlert["type"], number> = {
  bill_request: 0,
  help: 1,
  confirm_order: 2,
  new_order: 4,
  ready: 5,
  unpaid_kiosk: 6,
  void_request: 7,
  preparing: 8,
  reservation: 9,
};
/** News that needs nothing done now: chimes once. Being prepared is listed under Earlier, bookings under Reservations. */
export const isEarlier = (a: StaffAlert) => a.type === "preparing" || a.type === "reservation";
const VOID_TO_APPROVE_RANK = 3;
const byRank = (a: StaffAlert, b: StaffAlert) => RANK[a.type] - RANK[b.type] || a.createdAt.localeCompare(b.createdAt);

/**
 * W-03, W-04, W-07, W-08 (v2, 22 Dec): alerts stay here until someone handles them. "Needs you" holds everything
 * waiting on the waiter; "Reservations" (v2 Figma sidebar) holds parties due within 15 minutes, with Seat guests, and
 * news of bookings for their tables (R-02, R-03; cleared with Seen, or when the party is seated or released); "Earlier"
 * holds Being prepared (clears at Ready).
 */
export function AlertTray({ me, alerts, voids, onOpenTable, onKioskPay, onDecideVoid, reserved, onSeat, seating, reminders, onToggleReminders }: Props) {
  const now = useNow(15_000);
  const { run, pending, error } = useRun();
  const needs = alerts.filter((a) => !isEarlier(a)).sort(byRank);
  const earlier = alerts.filter((a) => a.type === "preparing").sort(byRank);
  const bookings = alerts.filter((a) => a.type === "reservation").sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const due = now
    ? reserved
        .filter((t) => t.reservation && Date.parse(t.reservation.startsAt) - now <= DUE_BEFORE_MS)
        .sort((a, b) => a.reservation!.startsAt.localeCompare(b.reservation!.startsAt))
    : [];
  // Voids to approve slot in after first orders to confirm.
  const before = needs.filter((a) => RANK[a.type] < VOID_TO_APPROVE_RANK);
  const after = needs.filter((a) => RANK[a.type] > VOID_TO_APPROVE_RANK);
  const count = needs.length + voids.length;
  // Booking alerts, and some others ("Table 12 drinks ready"), already name their table.
  const where = (a: StaffAlert) =>
    a.tableNumber && a.type !== "unpaid_kiosk" && a.type !== "reservation" && !new RegExp(`^Table ${a.tableNumber}\\b`).test(a.message) ? `Table ${a.tableNumber} · ${a.message}` : a.message;

  const actions = (a: StaffAlert) => (
    <>
      {a.type === "confirm_order" && a.tableId && (
        <Action primary onClick={() => onOpenTable(a.tableId!)}>
          Review order
        </Action>
      )}
      {a.type === "bill_request" && a.tableId && <Action onClick={() => onOpenTable(a.tableId!, "pay", a.tabId ?? undefined)}>Open bill</Action>}
      {a.type === "unpaid_kiosk" && a.orderId && <Action onClick={() => onKioskPay(a.orderId!)}>Mark paid</Action>}
      {a.type === "ready" && a.orderId && (
        <Action primary disabled={pending} onClick={() => run(() => servedFromAlert({ alertId: a.id, orderId: a.orderId! }))}>
          Served
        </Action>
      )}
      {a.type === "reservation" && (
        <Action disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
          Seen
        </Action>
      )}
      {(a.type === "new_order" || a.type === "preparing") && (
        <Action disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
          Got it
        </Action>
      )}
      {a.type === "help" && (
        <Action disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
          On my way
        </Action>
      )}
      {a.type === "void_request" && (
        <Action utility disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
          OK
        </Action>
      )}
      {a.tableId && a.type !== "confirm_order" && a.type !== "bill_request" && a.type !== "reservation" && (
        <Action utility onClick={() => onOpenTable(a.tableId!)}>
          Open table
        </Action>
      )}
    </>
  );

  const alertCard = (a: StaffAlert) => {
    const kind = KIND[a.type];
    return (
      <Card key={a.id} tone={kind.tone} icon={kind.icon} title={kind.title} time={since(a.createdAt, now)} ring={a.type === "ready"}>
        <p className="text-sm text-muted">{where(a)}</p>
        {a.type === "ready" && reminders && <p className="mt-0.5 text-sm text-[#7fd3a0]">Chimes every 30 s until served</p>}
        <div className="mt-2.5 flex flex-wrap gap-2">{actions(a)}</div>
      </Card>
    );
  };

  return (
    <div className="flex flex-col px-[18px] py-5">
      <div className="mb-3.5 flex items-center justify-between gap-2">
        <h2 className="text-[17px] font-bold">Alerts</h2>
        <button
          type="button"
          onClick={onToggleReminders}
          aria-pressed={reminders}
          className={cn("min-h-10 rounded-xl px-3 text-sm font-semibold active:opacity-75", reminders ? "bg-overlay text-[#e8e4da]" : "bg-gold-soft text-gold")}
        >
          {reminders ? "Reminders on" : "Reminders off"}
        </button>
      </div>
      {error && <p className="mb-2 rounded-xl bg-[#331613] px-3 py-2 text-sm text-[#f28b80]">{error}</p>}

      <Group title="Needs you" count={count} first />
      {count === 0 && <p className="py-4 text-sm text-faint">New orders, ready items and guests asking for help show up here.</p>}
      <p className="-mt-2 mb-3 text-sm text-faint">{reminders ? "New alerts chime, then again every 30 s until handled." : "New alerts still chime once. No 30-second reminders."}</p>
      <div className="grid gap-2 portrait:grid-cols-2">
        {before.map(alertCard)}
        {voids.map((v) => (
          <Card key={v.id} tone="gold" icon={<IconLock />} title="Void to approve" time={since(v.requestedAt, now)}>
            <p className="text-sm text-muted">
              {v.quantity} × {v.itemName} · <span className="tnum">{formatNaira(v.amountKobo)}</span>
            </p>
            <p className="text-sm text-muted">
              {[v.tableNumber ? `Table ${v.tableNumber}` : null, v.orderNumber ? `#${v.orderNumber}` : null, v.requestedBy].filter(Boolean).join(" · ")}: {v.reason}
            </p>
            <div className="mt-2.5 flex gap-2">
              <Action utility onClick={() => onDecideVoid(v.id, false)}>
                Decline
              </Action>
              <Action primary onClick={() => onDecideVoid(v.id, true)}>
                {me.role === "manager" ? "Approve" : "Approve (PIN)"}
              </Action>
            </div>
          </Card>
        ))}
        {after.map(alertCard)}
      </div>

      {(due.length > 0 || bookings.length > 0) && (
        <>
          <Group title="Reservations" count={due.length + bookings.length} />
          <div className="grid gap-2 portrait:grid-cols-2">
            {due.map((t) => {
              const r = t.reservation!;
              return (
                <Card key={r.id} tone="gold" icon={<IconCalendar />} title="Due now" time={dueIn(r.startsAt, now)}>
                  <p className="text-sm text-muted">
                    Table {t.number} · {hhmm(r.startsAt)} · {r.guestName}, party of {r.partySize}
                    {r.notes ? ` · “${r.notes}”` : ""}
                  </p>
                  {t.status === "free" ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <Action primary disabled={seating(r.id)} onClick={() => onSeat(r.id)}>
                        {seating(r.id) ? "Seating…" : "Seat guests"}
                      </Action>
                    </div>
                  ) : (
                    <>
                      <p className="pt-1 text-sm text-gold">The guests before are still at the table. Once they&apos;ve paid and left, seat the party.</p>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <Action utility onClick={() => onOpenTable(t.id)}>
                          Open table
                        </Action>
                      </div>
                    </>
                  )}
                </Card>
              );
            })}
            {bookings.map((a) => (
              <Card key={a.id} tone="neutral" icon={<IconCalendar />} title={bookingTitle(a)} time={since(a.createdAt, now)}>
                <p className="text-sm text-muted">{bookingText(a)}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">{actions(a)}</div>
              </Card>
            ))}
          </div>
        </>
      )}

      {earlier.length > 0 && (
        <>
          <Group title="Earlier" count={earlier.length} />
          <div className="grid gap-2 portrait:grid-cols-2">
            {earlier.map((a) => (
              <Card key={a.id} tone="neutral" icon={KIND[a.type].icon} title={KIND[a.type].title} time={since(a.createdAt, now)}>
                <p className="text-sm text-muted">
                  {where(a)}
                  {" · clears at Ready"}
                </p>
                <div className="mt-2.5 flex flex-wrap gap-2">{actions(a)}</div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** "in 6 min", "Now", "6 min late": how long until a booked party is due. */
function dueIn(iso: string, now: number) {
  const min = Math.round((Date.parse(iso) - now) / 60_000);
  return min > 0 ? `in ${min} min` : min === 0 ? "Now" : `${-min} min late`;
}

function Group({ title, count, first }: { title: string; count: number; first?: boolean }) {
  return (
    <div className={cn("mb-2 flex items-baseline gap-2", !first && "mt-[18px]")}>
      <h3 className="text-sm font-bold text-muted">{title}</h3>
      {count > 0 && <span className="tnum text-sm font-bold text-gold">{count}</span>}
    </div>
  );
}

function Card({ tone, icon, title, time, ring, children }: { tone: Tone; icon: ReactNode; title: string; time: string; ring?: boolean; children: ReactNode }) {
  return (
    <article className={cn("flex animate-rise items-start gap-3 rounded-[14px] border bg-surface p-3", ring ? "border-[#3c5b45]" : "border-line")}>
      <div className={cn("flex size-9 shrink-0 items-center justify-center rounded-[10px] [&>svg]:size-[18px]", box[tone])}>{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-2">
          <h4 className="font-bold leading-snug">{title}</h4>
          <span className="tnum whitespace-nowrap text-sm text-faint">{time}</span>
        </div>
        {children}
      </div>
    </article>
  );
}

function Action({ primary, utility, className, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; utility?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-10 items-center justify-center whitespace-nowrap rounded-xl px-3.5 text-sm font-semibold active:opacity-75 disabled:opacity-50",
        primary ? "bg-gold text-black" : utility ? "bg-overlay text-[#e8e4da]" : "bg-gold-soft text-gold",
        className,
      )}
      {...props}
    />
  );
}
