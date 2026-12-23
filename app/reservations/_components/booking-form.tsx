"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { IconArrowLeft, IconWarning } from "@/components/ui/icons";
import { Pill } from "@/components/ui/pill";
import { Stepper } from "@/components/ui/stepper";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import type { Booking, BookingTable, TableNight as TableNightData } from "@/lib/data/reservations";
import { localE164 } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { bookReservation, editReservation, tableClashes, tableNight } from "../actions";
import { STATUS } from "./day-view";
import { addDays, dayLabel, hhmm, lagosParts, noonOf, serviceDayOf, toInstant } from "./format";

const HOLD = 2 * 60 * 60 * 1000;
type Clashes = Record<string, { guestName: string; startsAt: string }>;

/** A night runs past midnight: a time before 06:00 belongs to the night of the date picked. */
const instantOf = (night: string, time: string) => toInstant(time < "06:00" ? addDays(night, 1) : night, time);

/** The next half hour, or 20:00 when booking ahead. */
function defaultTime(night: string): string {
  const now = Date.now();
  if (serviceDayOf(new Date(now).toISOString()) !== night) return "20:00";
  const next = new Date(Math.ceil((now + 15 * 60 * 1000) / (30 * 60 * 1000)) * 30 * 60 * 1000).toISOString();
  return lagosParts(next).time;
}

const surname = (name: string) => name.trim().split(/\s+/).pop() ?? name;

/**
 * R-02 / R-03: book a table, or change a booking (the v2 Figma's "New booking"). The table picker greys out tables
 * already booked within 2 hours of the time; the database refuses a clash too.
 */
export function BookingForm({ tables, date, booking, onDone, onCancel }: { tables: BookingTable[]; date: string; booking?: Booking; onDone: (id: string, startsAt: string) => void; onCancel: () => void }) {
  const ids = useId();
  const { run, pending, error } = useRun();
  const [name, setName] = useState(booking?.guestName ?? "");
  const [phone, setPhone] = useState(booking?.phone ? localE164(booking.phone) : "");
  const [night, setNight] = useState(booking ? serviceDayOf(booking.startsAt) : date);
  const [time, setTime] = useState(() => (booking ? lagosParts(booking.startsAt).time : defaultTime(date)));
  const [party, setParty] = useState(booking?.partySize ?? 2);
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [tableId, setTableId] = useState<string | null>(booking?.tableId ?? null);
  const [clashes, setClashes] = useState<Clashes>({});
  const [missing, setMissing] = useState(false);

  const startsAt = /^\d{2}:\d{2}$/.test(time) && /^\d{4}-\d{2}-\d{2}$/.test(night) ? instantOf(night, time) : null;
  // A time already past can't be booked (the database refuses it too). A change may keep the booking's own time, so a
  // party still waiting can be moved to a table that has freed.
  const now = useNow(30_000);
  const keepsTime = Boolean(booking && startsAt && Date.parse(startsAt) === Date.parse(booking.startsAt));
  const past = Boolean(now && startsAt && Date.parse(startsAt) < now && !keepsTime);
  const today = now ? serviceDayOf(new Date(now).toISOString()) : undefined;

  // Which tables are taken at this time. Refetched when the time changes and after a refused booking.
  useEffect(() => {
    if (!startsAt) return;
    let live = true;
    tableClashes({ startsAt, exceptId: booking?.id })
      .then((res) => {
        if (live && res.ok) setClashes(res.data);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [startsAt, booking?.id, error]);

  // The picked table's bookings across the night, keyed so a slow answer for another table or night is never shown.
  const nightKey = tableId && /^\d{4}-\d{2}-\d{2}$/.test(night) ? `${tableId}|${night}` : null;
  const [nightOf, setNightOf] = useState<{ key: string; data: TableNightData } | null>(null);
  useEffect(() => {
    if (!nightKey) return;
    const [t, d] = nightKey.split("|") as [string, string];
    let live = true;
    tableNight({ tableId: t, date: d })
      .then((res) => {
        if (live && res.ok) setNightOf({ key: nightKey, data: res.data });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [nightKey, error]);
  const tableNightData = nightOf && nightOf.key === nightKey ? nightOf.data : null;

  const table = tables.find((t) => t.id === tableId) ?? null;
  const clash = tableId ? clashes[tableId] : undefined;
  const sections = useMemo(() => [...new Set(tables.map((t) => t.section))], [tables]);
  const endsAt = startsAt ? new Date(startsAt).getTime() + HOLD : null;

  const submit = () => {
    if (past) return;
    if (!name.trim() || !table || !startsAt) {
      setMissing(true);
      return;
    }
    const input = { tableId: table.id, guestName: name, phone: phone.trim() || undefined, partySize: party, startsAt, notes: notes.trim() || undefined };
    if (booking) run(() => editReservation({ ...input, reservationId: booking.id }), () => onDone(booking.id, startsAt));
    else run(() => bookReservation(input), (id) => onDone(id, startsAt));
  };

  const field = "h-12 w-full rounded-xl border border-line bg-raised px-4 text-[16px] text-fg outline-none placeholder:text-subtle focus:border-gold";
  const label = "pb-2 text-[14px] font-semibold text-muted";

  return (
    <div className="flex flex-col">
      <header className="flex items-end gap-4">
        <button type="button" aria-label="Back" onClick={onCancel} className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-overlay active:opacity-75">
          <IconArrowLeft className="size-5" />
        </button>
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase leading-[17.4px] tracking-[1.44px] text-gold">{booking ? `— Booking · Table ${booking.tableNumber}` : "— Reservations"}</p>
          <h1 className="pt-2 font-display text-[38px] leading-[39.9px] tracking-[-0.38px]">{booking ? "Change booking" : "New booking"}</h1>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,7fr)] items-start gap-4 pt-6 portrait:grid-cols-1">
        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
          <h2 className="text-[16px] font-semibold">Guest</h2>
          <label className="flex flex-col">
            <span className={label}>Name</span>
            <input className={cn(field, missing && !name.trim() && "border-[#f28b80]")} value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="off" placeholder="Name on the booking" />
          </label>
          <label className="flex flex-col">
            <span className={label}>
              Phone <span className="font-normal">(optional)</span>
            </span>
            <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" maxLength={20} autoComplete="off" placeholder="0803 123 4567" />
          </label>

          <hr className="border-line" />
          <h2 className="text-[16px] font-semibold">When</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col">
              <span className={label}>Night of</span>
              <input type="date" className={field} value={night} min={keepsTime ? undefined : today} onChange={(e) => setNight(e.target.value)} />
            </label>
            <label className="flex flex-col">
              <span className={label}>Time</span>
              <input type="time" step={900} className={field} value={time} onChange={(e) => setTime(e.target.value)} />
            </label>
          </div>
          {past ? (
            <p role="alert" className="-mt-1 text-[14px] text-[#f28b80]">
              That time has already passed. Pick a later time.
            </p>
          ) : (
            <p className="-mt-1 text-[14px] text-muted">{startsAt ? `${dayLabel(noonOf(night))}${time < "06:00" ? ", after midnight" : ""} · ${hhmm(startsAt)}` : "Pick a date and time."}</p>
          )}
          <div className="flex items-center justify-between gap-4">
            <span id={`${ids}-party`} className="text-[14px] font-semibold text-muted">
              Party size
            </span>
            <Stepper value={party} onChange={setParty} min={1} max={50} label="Party size" />
          </div>
          <label className="flex flex-col">
            <span className={label}>Notes for the waiter</span>
            <textarea className={cn(field, "h-24 resize-none py-3")} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={300} placeholder="Birthday, cake at midnight…" />
          </label>
        </section>

        <section className="flex flex-col gap-4 rounded-2xl border border-line bg-card p-5">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="text-[16px] font-semibold">Table</h2>
            {startsAt && endsAt && (
              <p className="text-[14px] text-muted">
                {table && !clash ? `Free for ${hhmm(startsAt)} – ${hhmm(endsAt)}` : `Holds ${hhmm(startsAt)} – ${hhmm(endsAt)}`}
              </p>
            )}
          </div>

          {clash && table && startsAt && (
            <div role="alert" className="flex gap-3 rounded-xl border border-[#f28b8054] bg-[#331613] p-4">
              <IconWarning className="size-[22px] shrink-0 text-[#f28b80]" />
              <div>
                <p className="text-[14px] font-semibold text-[#f28b80]">
                  Table {table.number} is taken at {hhmm(startsAt)}
                </p>
                <p className="text-[14px] text-[#e8e4da]">
                  {clash.guestName} has it {hhmm(clash.startsAt)} – {hhmm(new Date(clash.startsAt).getTime() + HOLD)}. Pick a free table or another time.
                </p>
              </div>
            </div>
          )}

          {sections.map((section) => (
            <div key={section} className="flex flex-col gap-2">
              {sections.length > 1 && <p className="text-[13px] font-semibold text-[#a39e93]">{section}</p>}
              <div className="grid grid-cols-4 gap-2">
                {tables
                  .filter((t) => t.section === section)
                  .map((t) => {
                    const taken = clashes[t.id];
                    const on = t.id === tableId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTableId(t.id)}
                        aria-pressed={on}
                        className={cn(
                          "flex min-h-[68px] flex-col items-start justify-center rounded-xl px-3 py-2 text-left active:opacity-75",
                          on ? "bg-gold text-[#0a0a0a]" : taken ? "border border-line bg-raised opacity-50" : "border border-line bg-raised",
                        )}
                      >
                        <span className="text-[18px] font-bold leading-6">{t.number}</span>
                        <span className={cn("w-full truncate text-[13px]", on ? "text-[#0a0a0a]" : taken ? "text-[#f28b80]" : "text-muted")}>
                          {on ? (taken ? `Taken · ${surname(taken.guestName)}` : "Selected") : taken ? `${surname(taken.guestName)} ${hhmm(taken.startsAt)}` : `${t.section} · free`}
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          ))}
          {missing && !table && <p className="text-[14px] text-[#f28b80]">Pick a table.</p>}

          {table && <TableNight table={table} night={night} data={tableNightData} editingId={booking?.id} startsAt={startsAt} clash={Boolean(clash)} />}

          <div className="mt-1 flex flex-col gap-3 border-t border-line pt-4">
            {table ? (
              <div>
                <p className="text-[14px] font-semibold">
                  Table {table.number} · {table.section}
                  <span className="font-normal text-muted"> · {table.waiter ? `Waiter: ${table.waiter}` : "No waiter assigned"}</span>
                </p>
                <p className="text-[14px] text-muted">{table.waiter ? `${table.waiter} gets` : "Every waiter gets"} an alert with the table, time, name, party size and notes.</p>
              </div>
            ) : (
              <p className="text-[14px] text-muted">The table&apos;s waiter gets an alert with the table, time, name, party size and notes.</p>
            )}
            {missing && !name.trim() && <p className="text-[14px] text-[#f28b80]">Add the guest&apos;s name.</p>}
            {error && (
              <p role="alert" className="text-[14px] text-[#f28b80]">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-3">
              <button type="button" onClick={onCancel} className="min-h-12 rounded-[12px] bg-overlay px-5 text-[14px] font-semibold text-[#e8e4da] active:opacity-75">
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={pending || Boolean(clash) || past}
                className="min-h-12 rounded-[12px] bg-gold px-5 text-[14px] font-semibold text-[#0a0a0a] active:opacity-75 disabled:bg-raised disabled:text-subtle"
              >
                {pending ? "Saving…" : booking ? "Save changes" : table ? `Book Table ${table.number}` : "Book table"}
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

/** The picked table across the night: its bookings and walk-ins in time order, with this booking placed among them. */
function TableNight({ table, night, data, editingId, startsAt, clash }: { table: BookingTable; night: string; data: TableNightData | null; editingId?: string; startsAt: string | null; clash: boolean }) {
  type Entry = { kind: "booking"; at: number; b: Booking } | { kind: "walkIn"; at: number; end: number | null; guests: number } | { kind: "this"; at: number };
  const bookings = (data?.bookings ?? []).filter((b) => b.id !== editingId);
  const entries: Entry[] = [
    ...bookings.map((b) => ({ kind: "booking" as const, at: new Date(b.startsAt).getTime(), b })),
    ...(data?.walkIns ?? []).map((w) => ({ kind: "walkIn" as const, at: new Date(w.start).getTime(), end: w.end ? new Date(w.end).getTime() : null, guests: w.guests })),
    ...(startsAt ? [{ kind: "this" as const, at: new Date(startsAt).getTime() }] : []),
  ].sort((x, y) => x.at - y.at);
  const empty = entries.every((e) => e.kind === "this");

  const time = "w-[104px] shrink-0 text-[14px] font-semibold";
  const row = "flex items-center gap-3 rounded-xl border px-3 py-2";

  return (
    <div className="flex flex-col gap-2 border-t border-line pt-4">
      <p className="text-[14px] font-semibold">
        Table {table.number} · {dayLabel(noonOf(night))}
      </p>
      {data === null ? (
        <p className="text-[14px] text-muted">Loading the table&apos;s night…</p>
      ) : (
        <>
          {empty && <p className="text-[14px] text-muted">Nothing else on this table this night.</p>}
          <ol className="flex flex-col gap-1.5">
            {entries.map((e) => {
              if (e.kind === "this") {
                return (
                  <li key="this" className={cn(row, clash ? "border-[#f28b8054] bg-[#331613]" : "border-gold-line bg-gold-soft")}>
                    <span className={time}>
                      {hhmm(e.at)} – {hhmm(e.at + HOLD)}
                    </span>
                    <span className={cn("min-w-0 flex-1 truncate text-[14px] font-semibold", clash ? "text-[#f28b80]" : "text-gold")}>{editingId ? "This booking" : "New booking"}</span>
                    <Pill tone={clash ? "bad" : "gold"}>{clash ? "Clashes" : editingId ? "Moving here" : "New"}</Pill>
                  </li>
                );
              }
              if (e.kind === "walkIn") {
                return (
                  <li key={`w${e.at}`} className={cn(row, "border-line bg-raised")}>
                    <span className={time}>
                      {hhmm(e.at)} – {e.end ? hhmm(e.end) : "now"}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[14px]">
                      Walk-in{e.guests > 0 ? ` · ${e.guests} guest${e.guests === 1 ? "" : "s"}` : ""}
                      {serviceDayOf(new Date(e.at).toISOString()) !== night && <span className="text-muted"> · since {dayLabel(e.at)}</span>}
                    </span>
                    <Pill tone={e.end ? "neutral" : "ok"}>{e.end ? "Left" : "At the table"}</Pill>
                  </li>
                );
              }
              const b = e.b;
              const struck = b.status === "cancelled" || b.status === "no_show";
              return (
                <li key={b.id} className={cn(row, "border-line bg-raised")}>
                  <span className={cn(time, struck && "text-faint line-through")}>
                    {hhmm(e.at)} – {hhmm(e.at + HOLD)}
                  </span>
                  <span className={cn("min-w-0 flex-1 truncate text-[14px]", struck && "text-faint line-through")}>
                    {b.guestName} · {b.partySize}
                  </span>
                  <Pill tone={STATUS[b.status].tone}>{STATUS[b.status].label}</Pill>
                </li>
              );
            })}
          </ol>
        </>
      )}
    </div>
  );
}
