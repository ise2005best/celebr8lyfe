import "server-only";
import { db } from "@/lib/supabase/server";

// M2 reservations (R-01…R-06). Rules agreed on 22 Dec, enforced by migration 20261222000700:
// a booking holds its table for 2 hours from its time; the table shows Reserved from 2 hours before until the guests
// are seated, the booking is cancelled, or it's released. Migration 20261222000800 (busy night): release comes 1 hour
// after the later of its time and the moment its table last freed, so a party waiting for the guests before to leave is
// never a no-show. The database decides (expire_reservations); a booking still 'booked' here is live.

export const HOLD_MS = 2 * 60 * 60 * 1000;
export const RESERVED_BEFORE_MS = 2 * 60 * 60 * 1000;
export const RELEASE_AFTER_MS = 60 * 60 * 1000;
/** "Due now" on the day view: from 15 minutes before the booked time until it's released. */
const DUE_BEFORE_MS = 15 * 60 * 1000;

/** What the screens show. "due" and the no-show of a booking past its hour are worked out from the clock. */
export type BookingStatus = "booked" | "due" | "seated" | "cancelled" | "no_show";

export type Booking = {
  id: string;
  tableId: string;
  tableNumber: number;
  section: string;
  waiter: string | null;
  guestName: string;
  phone: string | null;
  partySize: number;
  startsAt: string;
  notes: string | null;
  status: BookingStatus;
  /** True while the table shows as Reserved to staff and on its QR page. */
  holding: boolean;
};

export type BookingTable = { id: string; number: number; section: string; waiter: string | null };

export type ReservationsDay = { date: string; bookings: Booking[]; tables: BookingTable[] };

type Row = {
  id: string;
  table_id: string;
  guest_name: string;
  phone: string | null;
  party_size: number;
  starts_at: string;
  status: "booked" | "seated" | "cancelled" | "no_show";
  notes: string | null;
  tables: { number: number; section: string; staff: { name: string } | { name: string }[] | null } | null;
};

const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

/** Today's service day in Lagos. A night runs past midnight, so the day turns over at 06:00. */
export function serviceDay(now = Date.now()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(now - 6 * 60 * 60 * 1000));
}

/** 06:00 Lagos (UTC+1, no daylight saving) on `date`, to 06:00 the next day. */
export function dayRange(date: string): [string, string] {
  const start = new Date(`${date}T06:00:00+01:00`);
  return [start.toISOString(), new Date(start.getTime() + 24 * 60 * 60 * 1000).toISOString()];
}

/** A booking past its time that the database hasn't released is still live: its party is due, or waiting for the table. */
export function bookingStatus(status: Row["status"], startsAt: string, now = Date.now()): BookingStatus {
  if (status !== "booked") return status;
  return now >= new Date(startsAt).getTime() - DUE_BEFORE_MS ? "due" : "booked";
}

export function isHolding(status: Row["status"], startsAt: string, now = Date.now()): boolean {
  return status === "booked" && now >= new Date(startsAt).getTime() - RESERVED_BEFORE_MS;
}

/** True when a booking still 'booked' is past its hour: expire_reservations may have a no-show to mark. */
export const mayExpire = (bookings: { starts_at: string; status?: string }[], now = Date.now()) =>
  bookings.some((r) => (r.status ?? "booked") === "booked" && new Date(r.starts_at).getTime() + RELEASE_AFTER_MS < now);

const SELECT = "id, table_id, guest_name, phone, party_size, starts_at, status, notes, tables(number, section, staff(name))";

function toBooking(r: Row, now: number): Booking {
  return {
    id: r.id,
    tableId: r.table_id,
    tableNumber: r.tables?.number ?? 0,
    section: r.tables?.section ?? "",
    waiter: one(r.tables?.staff)?.name ?? null,
    guestName: r.guest_name,
    phone: r.phone,
    partySize: r.party_size,
    startsAt: r.starts_at,
    notes: r.notes,
    status: bookingStatus(r.status, r.starts_at, now),
    holding: isHolding(r.status, r.starts_at, now),
  };
}

/** Marks bookings nobody came for as no-shows (not while their table is still occupied). Its change pings the screens. */
export async function expireReservations() {
  await db().rpc("expire_reservations");
}

/** R-05: a service day's bookings in time order, with every table (for the timeline and the booking form). */
export async function getReservationsDay(date: string): Promise<ReservationsDay> {
  const supabase = db();
  const [from, to] = dayRange(date);
  const [resRes, tablesRes] = await Promise.all([
    supabase.from("reservations").select(SELECT).gte("starts_at", from).lt("starts_at", to).order("starts_at"),
    supabase.from("tables").select("id, number, section, staff(name)").order("number"),
  ]);
  if (resRes.error) throw new Error(`Reservations load failed: ${resRes.error.message}`);
  if (tablesRes.error) throw new Error(`Tables load failed: ${tablesRes.error.message}`);
  const now = Date.now();
  const rows = (resRes.data ?? []) as unknown as Row[];
  // Only when a booking is past its hour: the update then pings "reservations" and this loads again, corrected.
  if (mayExpire(rows, now)) await expireReservations();
  return {
    date,
    bookings: rows.map((r) => toBooking(r, now)),
    tables: (tablesRes.data ?? []).map((t) => ({ id: t.id as string, number: t.number as number, section: t.section as string, waiter: one(t.staff as { name: string } | { name: string }[] | null)?.name ?? null })),
  };
}

/** Guests who sat at a table without a booking: one stretch from the first tab opening to the last one closing. */
export type WalkIn = { start: string; end: string | null; guests: number };

export type TableNight = { bookings: Booking[]; walkIns: WalkIn[] };

/**
 * For the booking form: one table across a service day. Its bookings (cancelled and no-shows included), and its
 * walk-ins: the table's tabs merged into sittings, leaving out the sitting a seated booking opened.
 */
export async function getTableNight(tableId: string, date: string): Promise<TableNight> {
  const supabase = db();
  const [from, to] = dayRange(date);
  const [resRes, tabsRes] = await Promise.all([
    supabase.from("reservations").select(`${SELECT}, seated_at`).eq("table_id", tableId).gte("starts_at", from).lt("starts_at", to).order("starts_at"),
    supabase.from("tabs").select("opened_at, closed_at, tab_guests(guest_id)").eq("table_id", tableId).lt("opened_at", to).or(`closed_at.is.null,closed_at.gt.${from}`).order("opened_at"),
  ]);
  if (resRes.error) throw new Error(resRes.error.message);
  if (tabsRes.error) throw new Error(tabsRes.error.message);
  const now = Date.now();
  const rows = (resRes.data ?? []) as unknown as (Row & { seated_at: string | null })[];

  // Overlapping tabs are one sitting: the table frees only once every tab on it has closed.
  const sittings: { start: number; end: number; guests: Set<string> }[] = [];
  for (const t of tabsRes.data ?? []) {
    const start = new Date(t.opened_at as string).getTime();
    const end = t.closed_at ? new Date(t.closed_at as string).getTime() : Infinity;
    const guests = ((t.tab_guests ?? []) as { guest_id: string }[]).map((g) => g.guest_id);
    const last = sittings.at(-1);
    if (last && start <= last.end) {
      last.end = Math.max(last.end, end);
      for (const g of guests) last.guests.add(g);
    } else sittings.push({ start, end, guests: new Set(guests) });
  }
  const seatedAt = rows.filter((r) => r.seated_at).map((r) => new Date(r.seated_at!).getTime());
  const nightStart = new Date(from).getTime();
  const walkIns = sittings
    // A tab still open counts until now, so it never shows on a night still to come.
    .filter((s) => Math.min(s.end, now) > nightStart)
    .filter((s) => !seatedAt.some((at) => at >= s.start - 2 * 60 * 1000 && at <= s.end))
    .map((s) => ({ start: new Date(s.start).toISOString(), end: Number.isFinite(s.end) ? new Date(s.end).toISOString() : null, guests: s.guests.size }));

  return { bookings: rows.map((r) => toBooking(r, now)), walkIns };
}

/** For the booking form's table picker: which tables have a live booking within 2 hours of `startsAt`. */
export async function getTableClashes(startsAt: string, exceptId: string | null): Promise<Record<string, { guestName: string; startsAt: string }>> {
  const at = new Date(startsAt).getTime();
  await expireReservations();
  const { data, error } = await db()
    .from("reservations")
    .select("id, table_id, guest_name, starts_at, status")
    .in("status", ["booked", "seated"])
    .gt("starts_at", new Date(at - HOLD_MS).toISOString())
    .lt("starts_at", new Date(at + HOLD_MS).toISOString())
    .order("starts_at");
  if (error) throw new Error(error.message);
  const taken: Record<string, { guestName: string; startsAt: string }> = {};
  for (const r of data ?? []) {
    if (r.id === exceptId || taken[r.table_id as string]) continue;
    taken[r.table_id as string] = { guestName: r.guest_name as string, startsAt: r.starts_at as string };
  }
  return taken;
}

export type HistoryEntry = { at: string; what: string; by: string | null };

/** The booking's history: who booked, changed, seated or cancelled it, and which waiter was alerted. */
export async function getBookingHistory(id: string): Promise<HistoryEntry[]> {
  const supabase = db();
  const [auditRes, alertsRes] = await Promise.all([
    supabase.from("audit_log").select("action, data, created_at, staff(name)").eq("entity", "reservations").eq("entity_id", id).order("created_at"),
    supabase.from("alerts").select("message, created_at, staff!alerts_target_staff_id_fkey(name)").eq("reservation_id", id).order("created_at"),
  ]);
  if (auditRes.error) throw new Error(auditRes.error.message);
  const entries: HistoryEntry[] = [];
  const WHAT: Record<string, string> = {
    "reservation.booked": "Booked",
    "reservation.edited": "Booking changed",
    "reservation.seated": "Guests seated",
    "reservation.cancelled": "Booking cancelled",
  };
  for (const a of auditRes.data ?? []) {
    entries.push({ at: a.created_at as string, what: WHAT[a.action as string] ?? (a.action as string), by: one(a.staff as { name: string } | { name: string }[] | null)?.name ?? null });
  }
  for (const a of alertsRes.error ? [] : (alertsRes.data ?? [])) {
    const who = one(a.staff as { name: string } | { name: string }[] | null)?.name;
    entries.push({ at: a.created_at as string, what: who ? `${who} was alerted` : "Every waiter was alerted", by: "System" });
  }
  return entries.sort((x, y) => y.at.localeCompare(x.at));
}
