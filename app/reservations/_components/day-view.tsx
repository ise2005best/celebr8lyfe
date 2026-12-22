"use client";

import { IconBack, IconChevron } from "@/components/ui/icons";
import { Pill, type PillTone } from "@/components/ui/pill";
import { useNow } from "@/components/staff/use-alert-sound";
import type { Booking, BookingStatus, ReservationsDay } from "@/lib/data/reservations";
import { cn } from "@/lib/cn";
import { addDays, dayLabel, hhmm, noonOf } from "./format";

const HOUR = 60 * 60 * 1000;
const HOLD = 2 * HOUR;
const RELEASE = HOUR;

export const STATUS: Record<BookingStatus, { label: string; tone: PillTone }> = {
  seated: { label: "Arrived", tone: "ok" },
  no_show: { label: "No-show", tone: "warn" },
  cancelled: { label: "Cancelled", tone: "bad" },
  due: { label: "Due now", tone: "gold" },
  booked: { label: "Booked", tone: "neutral" },
};

const BAR: Record<BookingStatus, string> = {
  seated: "bg-[#12291c] border-[#7fd3a054] [--t:#7fd3a0]",
  cancelled: "bg-[#331613] border-[#f28b8054] [--t:#f28b80]",
  no_show: "bg-[#2e2210] border-[#f2b65a54] [--t:#f2b65a]",
  due: "bg-[#252013] border-[#c8a94d54] [--t:#c8a94d]",
  booked: "bg-[#1f1d19] border-[#b4aea254] [--t:#b4aea2]",
};

const struck = (b: Booking) => b.status === "cancelled" || b.status === "no_show";

/** R-05: the day's bookings, as the v2 Figma's "Day view · iPad landscape". */
export function DayView({ day, today, onDay, onNew, onOpen }: { day: ReservationsDay; today: string; onDay: (date: string) => void; onNew: () => void; onOpen: (id: string) => void }) {
  const now = useNow(30_000);
  const live = day.bookings.filter((b) => b.status !== "cancelled");
  const guests = live.filter((b) => b.status !== "no_show").reduce((n, b) => n + b.partySize, 0);
  const cancelled = day.bookings.filter((b) => b.status === "cancelled").length;
  const noShows = day.bookings.filter((b) => b.status === "no_show").length;
  const arrived = day.bookings.filter((b) => b.status === "seated").length;
  const expected = day.bookings.filter((b) => b.status === "seated" || b.status === "booked" || b.status === "due").length;
  const next = day.bookings.find((b) => b.status === "booked" || b.status === "due");

  const days = Array.from({ length: 7 }, (_, i) => addDays(day.date, i - 2));

  return (
    <div className="flex flex-col">
      <header className="flex items-end gap-6">
        <div className="min-w-0">
          <p className="text-[12px] font-bold uppercase leading-[17.4px] tracking-[1.44px] text-gold">— Reservations</p>
          <h1 className="pt-2 font-display text-[38px] leading-[39.9px] tracking-[-0.38px]">{day.date === today ? `Tonight · ${dayLabel(noonOf(day.date))}` : dayLabel(noonOf(day.date))}</h1>
          <p className="pt-1.5 text-[14px] leading-[20.3px] text-muted">
            {plural(live.length, "booking")} · {plural(guests, "guest")}
          </p>
        </div>
        <div className="flex flex-1 justify-end">
          <button type="button" onClick={onNew} className="min-h-11 rounded-[12px] bg-gold px-[18px] text-[14px] font-semibold text-[#0a0a0a] active:opacity-75">
            New booking
          </button>
        </div>
      </header>

      <nav aria-label="Days" className="flex items-center gap-2 pt-6">
        <button type="button" aria-label="Earlier days" onClick={() => onDay(addDays(day.date, -7))} className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-overlay active:opacity-75">
          <IconBack className="size-5" />
        </button>
        <div className="flex min-w-0 gap-2 overflow-x-auto">
          {days.map((d) => {
            const on = d === day.date;
            const [wd, dd] = dayLabel(noonOf(d)).split(" ");
            return (
              <button
                key={d}
                type="button"
                onClick={() => onDay(d)}
                aria-current={on ? "date" : undefined}
                aria-label={`${dayLabel(noonOf(d))}${d === today ? " (today)" : ""}`}
                className={cn("relative flex size-16 shrink-0 flex-col items-center justify-center rounded-[14px] active:opacity-75", on ? "bg-gold text-[#0a0a0a]" : "border border-line bg-card text-[#e8e4da]")}
              >
                <span className="text-[14px] font-semibold leading-[20.3px] opacity-80">{wd}</span>
                <span className="text-[20px] font-bold leading-[29px]">{dd}</span>
                {d === today && !on && <i aria-hidden className="absolute bottom-1.5 size-1 rounded-full bg-gold" />}
              </button>
            );
          })}
        </div>
        <button type="button" aria-label="Later days" onClick={() => onDay(addDays(day.date, 7))} className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-overlay active:opacity-75">
          <IconChevron className="size-5" />
        </button>
      </nav>

      <section className="grid grid-cols-4 gap-3 pt-6 portrait:grid-cols-2">
        <Stat label="Bookings" value={live.length} sub={[cancelled && `${cancelled} cancelled`, noShows && plural(noShows, "no-show")].filter(Boolean).join(" · ") || undefined} subTone="bad" />
        <Stat label="Guests" value={guests} />
        <Stat label="Arrived" value={arrived} sub={expected ? `${arrived} of ${expected}` : undefined} />
        <Stat label="Next" value={next ? hhmm(next.startsAt) : "—"} sub={next ? `${next.guestName} · Table ${next.tableNumber}` : "Nothing else booked"} subTone={next ? "gold" : undefined} />
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-card px-2 py-1.5">
        {day.bookings.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-3 py-6">
            <p className="text-[14px] text-muted">No bookings for {dayLabel(noonOf(day.date))} yet.</p>
          </div>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-line text-[12px] font-semibold text-faint">
                <th className="p-3 font-semibold">Time</th>
                <th className="p-3 font-semibold">Guest</th>
                <th className="p-3 font-semibold">Party</th>
                <th className="p-3 font-semibold">Table</th>
                <th className="p-3 font-semibold portrait:hidden">Waiter</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="w-12 p-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {day.bookings.map((b) => (
                <tr key={b.id} onClick={() => onOpen(b.id)} className="cursor-pointer border-b border-[#1f1d19] last:border-0 active:bg-raised">
                  <td className={cn("p-3 text-[16px] font-bold", struck(b) && "text-faint line-through")}>{hhmm(b.startsAt)}</td>
                  <td className="p-3">
                    <p className={cn("text-[14px] font-semibold", struck(b) && "text-faint line-through")}>{b.guestName}</p>
                    {b.status === "no_show" ? (
                      <p className="text-[14px] text-gold">Released {hhmm(new Date(b.startsAt).getTime() + RELEASE)}</p>
                    ) : (
                      b.notes && <p className="line-clamp-1 text-[14px] text-gold">{b.notes}</p>
                    )}
                  </td>
                  <td className="p-3 text-[14px]">{b.partySize}</td>
                  <td className="whitespace-nowrap p-3 text-[14px]">
                    Table {b.tableNumber} <span className="text-[#a39e93]">· {b.section}</span>
                  </td>
                  <td className="p-3 text-[14px] portrait:hidden">{b.waiter ?? <span className="text-gold">No waiter · all alerted</span>}</td>
                  <td className="p-3">
                    <Pill tone={STATUS[b.status].tone} className="h-[26px] text-[13px]">
                      {STATUS[b.status].label}
                    </Pill>
                  </td>
                  <td className="p-3">
                    <button type="button" aria-label={`Open ${b.guestName}'s booking`} onClick={() => onOpen(b.id)} className="flex size-9 items-center justify-center rounded-[10px] bg-overlay active:opacity-75">
                      <IconChevron className="size-[18px]" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {day.bookings.length > 0 && <Timeline day={day} now={now} onOpen={onOpen} />}
    </div>
  );
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function Stat({ label, value, sub, subTone }: { label: string; value: string | number; sub?: string; subTone?: "bad" | "gold" }) {
  return (
    <div className="rounded-2xl border border-line bg-card px-5 py-[18px]">
      <p className="text-[14px] text-muted">{label}</p>
      <p className="pt-1 text-[30px] font-semibold leading-[1.2]">{value}</p>
      {sub && <p className={cn("truncate pt-0.5 text-[14px]", subTone === "bad" ? "text-[#f28b80]" : subTone === "gold" ? "text-gold" : "text-muted")}>{sub}</p>}
    </div>
  );
}

/** "Tables tonight": one row per booked table, each booking a bar as long as it holds the table (2 hours). */
function Timeline({ day, now, onOpen }: { day: ReservationsDay; now: number; onOpen: (id: string) => void }) {
  const base = new Date(`${day.date}T00:00:00+01:00`).getTime();
  const times = day.bookings.map((b) => new Date(b.startsAt).getTime());
  // From 18:00 (or the first booking's hour) to 02:00 (or 2 hours after the last booking), on whole hours.
  const start = Math.min(base + 18 * HOUR, Math.floor((Math.min(...times) - base) / HOUR) * HOUR + base);
  const end = Math.max(base + 26 * HOUR, Math.ceil((Math.max(...times) + HOLD - base) / HOUR) * HOUR + base);
  const span = end - start;
  const hours = Array.from({ length: span / HOUR + 1 }, (_, i) => start + i * HOUR);
  const at = (t: number) => `calc(92px + (100% - 92px) * ${(t - start) / span})`;
  const width = `calc((100% - 92px) * ${HOLD / span} - 4px)`;

  const rows = [...new Set(day.bookings.map((b) => b.tableId))]
    .map((id) => day.bookings.filter((b) => b.tableId === id))
    .sort((a, b) => a[0]!.tableNumber - b[0]!.tableNumber);
  const showNow = now >= start && now <= end;

  return (
    <section className="mt-6 rounded-2xl border border-line bg-card px-5 pb-5 pt-[18px]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="text-[16px] font-semibold">Tables tonight</h2>
        <p className="text-[13px] text-muted">A booking holds its table for 2 hours · shows Reserved from 2 hours before · released 1 hour after if nobody comes</p>
      </div>
      <div className="relative mt-4">
        <div className="relative h-6">
          {hours.map((h, i) => (
            <span key={h} className={cn("absolute top-0 text-[14px] text-[#a39e93]", i === hours.length - 1 ? "-translate-x-full" : i > 0 && "-translate-x-1/2")} style={{ left: at(h) }}>
              {hhmm(h)}
            </span>
          ))}
        </div>
        <div className="relative">
          {hours.map((h) => (
            <i key={h} aria-hidden className="absolute bottom-0 top-0 w-px bg-[#1a1917]" style={{ left: at(h) }} />
          ))}
          {rows.map((bookings) => (
            <div key={bookings[0]!.tableId} className="relative h-[58px] border-t border-[#1f1d19]">
              <div className="absolute left-0 top-0 flex h-full w-[92px] flex-col justify-center">
                <p className="text-[14px] font-semibold">Table {bookings[0]!.tableNumber}</p>
                <p className="text-[13px] text-[#a39e93]">{bookings[0]!.section}</p>
              </div>
              {bookings.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => onOpen(b.id)}
                  className={cn("absolute top-1.5 flex h-[45px] flex-col justify-center overflow-hidden rounded-[10px] border px-2.5 text-left active:opacity-75", BAR[b.status])}
                  style={{ left: `calc(${at(new Date(b.startsAt).getTime())} + 2px)`, width }}
                >
                  <span className="truncate text-[14px] font-semibold leading-[18px] text-(--t)">
                    {b.guestName} · {b.partySize}
                  </span>
                  <span className="truncate text-[13px] leading-[17px] text-[#bdb7aa]">
                    {hhmm(b.startsAt)} · {STATUS[b.status].label}
                  </span>
                </button>
              ))}
            </div>
          ))}
          {showNow && (
            <div aria-hidden className="pointer-events-none absolute -top-1 bottom-0 w-0.5 bg-gold" style={{ left: at(now) }}>
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 rounded-md bg-gold px-1.5 py-0.5 text-[13px] font-bold text-[#0a0a0a]">{hhmm(now)}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
