"use client";

import { useEffect, useState } from "react";
import { IconArrowLeft } from "@/components/ui/icons";
import { Pill } from "@/components/ui/pill";
import { useRun } from "@/components/staff/use-run";
import type { Booking, HistoryEntry } from "@/lib/data/reservations";
import { localE164 } from "@/lib/phone";
import { bookingHistory, cancelReservation, seatReservation } from "../actions";
import { STATUS } from "./day-view";
import { dayLabel, hhmm, initials } from "./format";

const HOUR = 60 * 60 * 1000;

/** How the table's hold ended, or will end, after "Reserved from HH:MM ·". */
const HOLD_END: Record<Booking["status"], (at: number) => string> = {
  booked: (at) => `released ${hhmm(at + HOUR)} if nobody comes`,
  due: (at) => `released ${hhmm(at + HOUR)} if nobody comes`,
  no_show: (at) => `released ${hhmm(at + HOUR)} because no one showed up`,
  cancelled: () => "table is free now",
  seated: () => "guests seated",
};

/** R-03 / R-04: one booking, with Mark seated, Cancel and its history (the v2 Figma's "Booking edit or cancel"). */
export function BookingDetail({ booking: b, onEdit, onBack }: { booking: Booking; onEdit: () => void; onBack: () => void }) {
  const { run, pending, error } = useRun();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[] | null>(null);
  const at = new Date(b.startsAt).getTime();
  const open = b.status === "booked" || b.status === "due";

  // The history changes with the booking's status (seated, cancelled), so it's refetched then.
  useEffect(() => {
    let live = true;
    bookingHistory({ reservationId: b.id })
      .then((res) => {
        if (live && res.ok) setHistory(res.data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [b.id, b.status, b.startsAt, b.tableId]);

  return (
    <div className="flex flex-col">
      <header className="flex items-end gap-4">
        <button type="button" aria-label="Back to the day view" onClick={onBack} className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-overlay active:opacity-75">
          <IconArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-bold uppercase leading-[17.4px] tracking-[1.44px] text-gold">— Booking · Table {b.tableNumber}</p>
          <h1 className="truncate pt-2 font-display text-[38px] leading-[39.9px] tracking-[-0.38px]">{b.guestName}</h1>
          <p className="pt-1.5 text-[14px] leading-[20.3px] text-muted">
            {dayLabel(b.startsAt)} · {hhmm(b.startsAt)} · party of {b.partySize}
          </p>
        </div>
        {open && (
          <button type="button" onClick={onEdit} className="min-h-11 shrink-0 rounded-[12px] bg-gold-soft px-[18px] text-[14px] font-semibold text-gold active:opacity-75">
            Edit booking
          </button>
        )}
      </header>

      <div className="grid grid-cols-[minmax(0,7fr)_minmax(0,5fr)] items-start gap-4 pt-6 portrait:grid-cols-1">
        <section className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-center gap-3">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#2b2513] text-[16px] font-bold text-[#e2c778]">{initials(b.guestName)}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[16px] font-semibold">{b.guestName}</p>
              <p className="text-[14px] text-muted">{b.phone ? localE164(b.phone) : "No phone number"}</p>
            </div>
            <Pill tone={STATUS[b.status].tone} className="h-[26px] text-[13px]">
              {STATUS[b.status].label}
            </Pill>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 border-t border-line pt-5">
            <Fact label="Date" value={dayLabel(b.startsAt)} />
            <Fact label="Time" value={`${hhmm(at)} – ${hhmm(at + 2 * HOUR)}`} />
            <Fact label="Table" value={`${b.tableNumber} · ${b.section}`} />
            <Fact label="Party" value={`${b.partySize} guest${b.partySize === 1 ? "" : "s"}`} />
            <Fact label="Waiter" value={b.waiter ?? "No waiter · all alerted"} gold={!b.waiter} />
            <Fact label="Reserved from" value={`${hhmm(at - 2 * HOUR)} · ${HOLD_END[b.status](at)}`} />
          </dl>
          <div className="border-t border-line pt-5">
            <p className="text-[14px] font-semibold text-muted">Notes</p>
            <p className="pt-1 text-[16px]">{b.notes || "No notes."}</p>
          </div>
        </section>

        <div className="flex flex-col gap-4">
          {open && (
            <section className="flex flex-col gap-3 rounded-2xl border border-gold-line bg-card p-5">
              <h2 className="text-[16px] font-semibold">Guests here?</h2>
              {b.holding ? (
                <>
                  <p className="text-[14px] text-muted">Mark seated clears Reserved and frees Table {b.tableNumber}&apos;s QR so the party can order.</p>
                  <button type="button" disabled={pending} onClick={() => run(() => seatReservation({ reservationId: b.id }))} className="min-h-12 rounded-[12px] bg-gold px-5 text-[14px] font-semibold text-[#0a0a0a] active:opacity-75 disabled:bg-raised disabled:text-subtle">
                    Mark seated
                  </button>
                </>
              ) : (
                <p className="text-[14px] text-muted">The party can be seated from {hhmm(at - 2 * HOUR)}, when Table {b.tableNumber} starts showing Reserved.</p>
              )}
            </section>
          )}
          {open && (
            <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5">
              <h2 className="text-[16px] font-semibold">Cancel this booking?</h2>
              <p className="text-[14px] text-muted">
                Table {b.tableNumber} becomes free right away and {b.waiter ?? "every waiter"} is told. This can&apos;t be undone.
              </p>
              {confirmCancel ? (
                <div className="flex gap-3">
                  <button type="button" onClick={() => setConfirmCancel(false)} className="min-h-12 flex-1 rounded-[12px] bg-overlay px-4 text-[14px] font-semibold text-[#e8e4da] active:opacity-75">
                    Keep booking
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => cancelReservation({ reservationId: b.id }), () => setConfirmCancel(false))}
                    className="min-h-12 flex-1 rounded-[12px] bg-[#331613] px-4 text-[14px] font-semibold text-[#f28b80] active:opacity-75 disabled:opacity-50"
                  >
                    Yes, cancel it
                  </button>
                </div>
              ) : (
                <div className="flex gap-3">
                  <button type="button" onClick={onBack} className="min-h-12 flex-1 rounded-[12px] bg-overlay px-4 text-[14px] font-semibold text-[#e8e4da] active:opacity-75">
                    Keep booking
                  </button>
                  <button type="button" onClick={() => setConfirmCancel(true)} className="min-h-12 flex-1 rounded-[12px] bg-gold-soft px-4 text-[14px] font-semibold text-gold active:opacity-75">
                    Cancel booking
                  </button>
                </div>
              )}
            </section>
          )}
          {error && (
            <p role="alert" className="text-[14px] text-[#f28b80]">
              {error}
            </p>
          )}
          <section className="flex flex-col gap-3 rounded-2xl border border-line bg-card p-5">
            <h2 className="text-[16px] font-semibold">History</h2>
            {history === null ? (
              <p className="text-[14px] text-muted">Loading…</p>
            ) : history.length === 0 ? (
              <p className="text-[14px] text-muted">Nothing yet.</p>
            ) : (
              <ol className="flex flex-col gap-3">
                {history.map((h, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="w-12 shrink-0 text-[14px] font-semibold text-muted">{hhmm(h.at)}</span>
                    <span className="min-w-0 text-[14px]">
                      {h.what}
                      {h.by && h.by !== "System" && <span className="text-muted"> · {h.by}</span>}
                      <span className="block text-[13px] text-faint">{dayLabel(h.at)}</span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Fact({ label, value, gold }: { label: string; value: string; gold?: boolean }) {
  return (
    <div>
      <dt className="text-[13px] font-semibold text-faint">{label}</dt>
      <dd className={gold ? "pt-0.5 text-[16px] text-gold" : "pt-0.5 text-[16px]"}>{value}</dd>
    </div>
  );
}
