"use server";

import { z } from "zod";
import { attempt } from "@/lib/errors";
import { getGuestTab, getTableByToken, type TableInfo } from "@/lib/data/table";
import { toE164 } from "@/lib/phone";
import { getGuestSession, getOrCreateDeviceId, setGuestSession } from "@/lib/session";
import { db, rpc } from "@/lib/supabase/server";

// Guests act only on their own tab at this table. The table comes from the QR token and the guest from their signed
// cookie; tab ids are never taken from the client.

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

const token = z.string().regex(/^[A-Za-z0-9_-]{6,64}$/);

async function tableFor(rawToken: string): Promise<TableInfo> {
  const parsed = token.safeParse(rawToken);
  if (!parsed.success) fail("table_not_found");
  const table = await getTableByToken(parsed.data);
  if (!table) fail("table_not_found");
  return table;
}

/** The guest's open tab at this table, or an error asking them to join. */
async function myOpenTab(rawToken: string) {
  const table = await tableFor(rawToken);
  const session = await getGuestSession();
  if (!session) fail("guest_not_on_tab");
  const tab = await getGuestTab(table, session.guestId);
  if (!tab || tab.status !== "open") fail("guest_not_on_tab");
  return { table, guestId: session.guestId, tab };
}

/** Every QR page open is recorded with an anonymous device id (feeds the table QR stats in the dashboard, M3). */
export async function recordScan(rawToken: string) {
  return attempt(async () => {
    const parsed = token.safeParse(rawToken);
    if (!parsed.success) return null;
    const device = await getOrCreateDeviceId();
    return rpc<string | null>("record_qr_scan", { p_token: parsed.data, p_device_id: device });
  });
}

/** A returning guest is recognised by phone and their name is filled in. */
export async function lookupName(phone: string) {
  return attempt(async () => {
    const e164 = toE164(phone);
    if (!e164) return null;
    const { data } = await db().from("guests").select("name").eq("phone", e164).maybeSingle();
    return (data?.name as string | undefined) ?? null;
  });
}

const joinSchema = z.object({
  token,
  name: z.string().trim().min(1).max(40),
  /** Optional (agreed 17 Dec): a guest may join with a name only. */
  phone: z.string().max(16).optional(),
  type: z.enum(["shared", "private"]),
  scanId: z.uuid().nullable().optional(),
});

/** T-02: a name (and a phone number if they like) once, then join the table's shared tab or start a private one. */
export async function joinTable(input: z.input<typeof joinSchema>) {
  return attempt(async () => {
    const parsed = joinSchema.safeParse(input);
    if (!parsed.success) fail("invalid_input");
    const given = parsed.data.phone?.replace(/\D/g, "") ?? "";
    const phone = given ? toE164(given) : null;
    if (given && !phone) fail("invalid_phone");
    const table = await tableFor(parsed.data.token);
    const guestId = await rpc<string>("upsert_guest", { p_phone: phone, p_name: parsed.data.name }).catch((err: Error) => {
      // Until migration 20261217000100 is applied, the database still needs a phone number.
      if (!phone && /null value in column "phone"/.test(err.message)) fail("phone_required");
      throw err;
    });
    await setGuestSession(guestId);
    await rpc<string>("join_tab", { p_table_id: table.id, p_guest_id: guestId, p_type: parsed.data.type, p_scan_id: parsed.data.scanId ?? null });
    return null;
  });
}

/** A guest already known on this phone moves to (or reopens) a tab without typing their details again. */
export async function startTab(input: { token: string; type: "shared" | "private" }) {
  return attempt(async () => {
    const type = z.enum(["shared", "private"]).parse(input.type);
    const table = await tableFor(input.token);
    const session = await getGuestSession();
    if (!session) fail("guest_not_on_tab");
    await rpc<string>("join_tab", { p_table_id: table.id, p_guest_id: session.guestId, p_type: type, p_scan_id: null });
    return null;
  });
}

const lineSchema = z
  .object({
    menuItemId: z.uuid().optional(),
    optionIds: z.array(z.uuid()).max(10).optional(),
    quantity: z.number().int().min(1).max(50),
    notes: z.string().max(200).optional(),
  })
  .refine((l) => Boolean(l.menuItemId) !== Boolean(l.optionIds?.length), "A line is a menu item or a custom drink");

const sendSchema = z.object({ token, lines: z.array(lineSchema).min(1).max(40) });

export type SentOrder = { orderId: string; orderNumber: number; status: "awaiting_confirmation" | "sent" };

/** T-03: the table's first order waits for the waiter; later orders go straight to the bar and kitchen. */
export async function sendTableOrder(input: z.input<typeof sendSchema>) {
  return attempt<SentOrder>(async () => {
    const parsed = sendSchema.safeParse(input);
    if (!parsed.success) fail("invalid_input");
    const { guestId, tab } = await myOpenTab(parsed.data.token);
    // More orders wait until the waiter has confirmed the table's first one (agreed 10 Dec).
    if (tab.awaitingConfirmation) fail("first_order_pending");
    const order = await rpc<{ order_id: string; order_number: number; status: SentOrder["status"] }>("place_order", {
      p: {
        channel: "table",
        guest_id: guestId,
        tab_id: tab.tabId,
        lines: parsed.data.lines.map((l) => ({ menu_item_id: l.menuItemId, option_ids: l.optionIds, quantity: l.quantity, notes: l.notes })),
      },
    });
    return { orderId: order.order_id, orderNumber: order.order_number, status: order.status };
  });
}

/** T-05: a guest takes off their own item until a station starts it. */
export async function removeMyLine(input: { token: string; lineId: string }) {
  return attempt(async () => {
    const lineId = z.uuid().parse(input.lineId);
    const { guestId } = await myOpenTab(input.token);
    await rpc("guest_remove_line", { p_guest_id: guestId, p_line_id: lineId });
    return null;
  });
}

/**
 * T-06: Call waiter alerts the table's waiter, with or without a tab (22 Dec). The table comes from the QR token; a
 * guest who has joined is named on the alert. Until migration 20261222000100 is applied, only a guest on a tab can
 * call (the phone asks the others to join first).
 */
export async function askForHelp(rawToken: string) {
  return attempt(async () => {
    const table = await tableFor(rawToken);
    const session = await getGuestSession();
    try {
      await rpc("guest_call_waiter", { p_table_id: table.id, p_guest_id: session?.guestId ?? null });
    } catch (err) {
      if (!/Could not find the function/i.test((err as Error).message)) throw err;
      const { guestId, tab } = await myOpenTab(rawToken);
      await rpc("guest_request_help", { p_guest_id: guestId, p_tab_id: tab.tabId });
    }
    return null;
  });
}

/** T-07: ready to pay. Shared tab: one payer or an equal split; private tab: the owner pays. */
export async function requestBill(input: { token: string; payers: number }) {
  return attempt<number[]>(async () => {
    const payers = z.number().int().min(1).max(30).parse(input.payers);
    const { guestId, tab } = await myOpenTab(input.token);
    const amounts = await rpc<number[]>("guest_request_bill", { p_guest_id: guestId, p_tab_id: tab.tabId, p_split_count: payers });
    return amounts.map(Number);
  });
}
