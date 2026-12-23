"use server";

import { z } from "zod";
import { getBookingHistory, getTableClashes, getTableNight } from "@/lib/data/reservations";
import { attempt } from "@/lib/errors";
import { toE164 } from "@/lib/phone";
import { requireStaff } from "@/lib/session";
import { rpc } from "@/lib/supabase/server";

// Reservations screen actions (R-01…R-05). Each checks the reservation manager's (or the manager's) session here, and
// the database function checks the role again.

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

const manager = () => requireStaff(["reservation_manager", "manager"], "reservations");
const id = z.uuid();

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) fail("invalid_input");
  return res.data;
}

const bookingSchema = z.object({
  tableId: id,
  guestName: z.string().trim().min(1).max(60),
  /** Optional, as the PRD's data model has it; when given it must be a real number. */
  phone: z.string().trim().max(20).optional(),
  partySize: z.number().int().min(1).max(50),
  startsAt: z.iso.datetime({ offset: true }),
  notes: z.string().trim().max(300).optional(),
});

function phoneOf(raw: string | undefined): string | null {
  if (!raw) return null;
  const e164 = toE164(raw);
  if (!e164) fail("invalid_phone");
  return e164;
}

/** R-02: book a table. The table shows as Reserved to all staff from 2 hours before. */
export async function bookReservation(input: z.input<typeof bookingSchema>) {
  return attempt(async () => {
    const me = await manager();
    const p = parse(bookingSchema, input);
    return rpc<string>("book_reservation", {
      p_staff_id: me.staffId,
      p_table_id: p.tableId,
      p_guest_name: p.guestName,
      p_phone: phoneOf(p.phone),
      p_party_size: p.partySize,
      p_starts_at: p.startsAt,
      p_notes: p.notes ?? null,
    });
  });
}

/** R-03: change a booking. */
export async function editReservation(input: z.input<typeof bookingSchema> & { reservationId: string }) {
  return attempt(async () => {
    const me = await manager();
    const p = parse(bookingSchema.extend({ reservationId: id }), input);
    await rpc("edit_reservation", {
      p_staff_id: me.staffId,
      p_reservation_id: p.reservationId,
      p_table_id: p.tableId,
      p_guest_name: p.guestName,
      p_phone: phoneOf(p.phone),
      p_party_size: p.partySize,
      p_starts_at: p.startsAt,
      p_notes: p.notes ?? null,
    });
    return null;
  });
}

/** R-03: cancel a booking. */
export async function cancelReservation(input: { reservationId: string }) {
  return attempt(async () => {
    const me = await manager();
    const p = parse(z.object({ reservationId: id }), input);
    await rpc("cancel_reservation", { p_staff_id: me.staffId, p_reservation_id: p.reservationId });
    return null;
  });
}

/** R-04: the guests are here. Clears Reserved and opens the table. */
export async function seatReservation(input: { reservationId: string }) {
  return attempt(async () => {
    const me = await manager();
    const p = parse(z.object({ reservationId: id }), input);
    await rpc("seat_reservation", { p_staff_id: me.staffId, p_reservation_id: p.reservationId });
    return null;
  });
}

/** The booking form's table picker: tables with a live booking within 2 hours of that time. */
export async function tableClashes(input: { startsAt: string; exceptId?: string }) {
  return attempt(async () => {
    await manager();
    const p = parse(z.object({ startsAt: z.iso.datetime({ offset: true }), exceptId: id.optional() }), input);
    return getTableClashes(p.startsAt, p.exceptId ?? null);
  });
}

/** The booking form: the picked table's bookings across the night. */
export async function tableNight(input: { tableId: string; date: string }) {
  return attempt(async () => {
    await manager();
    const p = parse(z.object({ tableId: id, date: z.iso.date() }), input);
    return getTableNight(p.tableId, p.date);
  });
}

/** Booking detail: its history. */
export async function bookingHistory(input: { reservationId: string }) {
  return attempt(async () => {
    await manager();
    const p = parse(z.object({ reservationId: id }), input);
    return getBookingHistory(p.reservationId);
  });
}
