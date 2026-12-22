"use server";

import { z } from "zod";
import { attempt } from "@/lib/errors";
import { getStock } from "@/lib/data/staff";
import { requireStaff } from "@/lib/session";
import { db, rpc } from "@/lib/supabase/server";

// Waiter tablet actions. Each checks the signed-in staff member's role here, and the database function checks it
// again (defence in depth). Staff may act on any table; guests never reach these.

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

const waiter = () => requireStaff(["waiter", "manager"], "waiter");
const id = z.uuid();
const method = z.enum(["card", "transfer", "ussd"]);
const reference = z.string().trim().min(1).max(60);

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const res = schema.safeParse(input);
  if (!res.success) fail("invalid_input");
  return res.data;
}

/** W-02: confirm or reject a table's first order. */
export async function confirmOrder(input: { orderId: string; accept: boolean; reason?: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ orderId: id, accept: z.boolean(), reason: z.string().trim().max(300).optional() }), input);
    await rpc("confirm_first_order", { p_staff_id: me.staffId, p_order_id: p.orderId, p_accept: p.accept, p_reason: p.reason ?? null });
    return null;
  });
}

/** Mark lines served at the table (from ready, or straight from the pass). */
export async function serveLines(input: { lineIds: string[] }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ lineIds: z.array(id).min(1).max(60) }), input);
    return rpc<number>("set_line_status", { p_staff_id: me.staffId, p_line_ids: p.lineIds, p_status: "served" });
  });
}

/** W-08: ask for a void; the item stays on the bill until a manager approves. Returns the void, so a manager standing
 * by can approve it at once with their PIN. */
export async function requestVoid(input: { lineId: string; reason: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ lineId: id, reason: z.string().trim().min(2).max(300) }), input);
    return rpc<string>("request_void", { p_staff_id: me.staffId, p_line_id: p.lineId, p_reason: p.reason });
  });
}

/** W-08: a manager approves or declines a void, signed in or by entering their PIN on this tablet. */
export async function decideVoid(input: { voidId: string; approve: boolean; managerPin?: string; note?: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(
      z.object({ voidId: id, approve: z.boolean(), managerPin: z.string().regex(/^\d{4,8}$/).optional(), note: z.string().trim().max(120).optional() }),
      input,
    );
    let managerId = me.role === "manager" ? me.staffId : null;
    if (!managerId) {
      if (!p.managerPin) fail("wrong_pin");
      const { data: managers, error } = await db().from("staff").select("id").eq("role", "manager").eq("active", true);
      if (error) throw new Error(error.message);
      for (const m of managers ?? []) {
        if (await rpc<boolean>("verify_staff_pin", { p_staff_id: m.id, p_pin: p.managerPin })) {
          managerId = m.id;
          break;
        }
      }
      if (!managerId) fail("wrong_pin");
    }
    await rpc("decide_void", { p_manager_id: managerId, p_void_id: p.voidId, p_approve: p.approve, p_note: p.note ?? null });
    return null;
  });
}

/** W-06: the amount was keyed into the POS and approved; record it with the POS reference. */
export async function takeTabPayment(input: { tabId: string; amountKobo: number; reference: string; method: "card" | "transfer" | "ussd" }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ tabId: id, amountKobo: z.number().int().positive(), reference, method }), input);
    await rpc("confirm_pos_payment", {
      p_staff_id: me.staffId,
      p_tab_id: p.tabId,
      p_order_id: null,
      p_amount_kobo: p.amountKobo,
      p_reference: p.reference,
      p_method: p.method,
      p_payer_guest_id: null,
    });
    return null;
  });
}

/** W-07: a pay-at-the-bar kiosk order paid on the POS. The amount is the order total, read by the server. */
export async function markKioskPaid(input: { orderId: string; reference: string; method: "card" | "transfer" | "ussd"; screen: "waiter" | "bar" }) {
  return attempt(async () => {
    const p = parse(z.object({ orderId: id, reference, method, screen: z.enum(["waiter", "bar"]) }), input);
    const me = await requireStaff(["waiter", "bar", "manager"], p.screen);
    const total = await rpc<number>("order_total", { p_order_id: p.orderId });
    await rpc("confirm_pos_payment", {
      p_staff_id: me.staffId,
      p_tab_id: null,
      p_order_id: p.orderId,
      p_amount_kobo: total,
      p_reference: p.reference,
      p_method: p.method,
      p_payer_guest_id: null,
    });
    return null;
  });
}

export async function acknowledgeAlert(input: { alertId: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ alertId: id }), input);
    await rpc("acknowledge_alert", { p_staff_id: me.staffId, p_alert_id: p.alertId });
    return null;
  });
}

/** Opens a free table (or reuses its shared tab) so the waiter can order for guests. */
export async function openTable(input: { tableId: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ tableId: id }), input);
    return rpc<string>("staff_open_shared_tab", { p_staff_id: me.staffId, p_table_id: p.tableId });
  });
}

/** Closes a table by hand, only at zero balance (e.g. guests left without ordering). */
export async function closeTable(input: { tableId: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ tableId: id }), input);
    await rpc("close_table", { p_staff_id: me.staffId, p_table_id: p.tableId });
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

/** W-05: order on behalf of guests. Goes on the chosen tab, or the table's shared tab (opened if needed). */
export async function placeWaiterOrder(input: { tableId: string; tabId?: string; lines: z.input<typeof lineSchema>[] }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ tableId: id, tabId: id.optional(), lines: z.array(lineSchema).min(1).max(40) }), input);
    let tabId = p.tabId;
    if (tabId) {
      const { data } = await db().from("tabs").select("table_id, status").eq("id", tabId).maybeSingle();
      if (!data || data.table_id !== p.tableId || data.status !== "open") fail("tab_not_open");
    } else {
      tabId = await rpc<string>("staff_open_shared_tab", { p_staff_id: me.staffId, p_table_id: p.tableId });
    }
    const order = await rpc<{ order_number: number }>("place_order", {
      p: {
        channel: "waiter",
        staff_id: me.staffId,
        tab_id: tabId,
        lines: p.lines.map((l) => ({ menu_item_id: l.menuItemId, option_ids: l.optionIds, quantity: l.quantity, notes: l.notes })),
      },
    });
    return { orderNumber: order.order_number };
  });
}

/** W-03: the ready items of an order were taken to the guest. Marks them served and clears the alert. */
export async function servedFromAlert(input: { alertId: string; orderId: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ alertId: id, orderId: id }), input);
    // Serve what this alert is about: the ready drinks, or the ready food. Older alerts without a station cover both.
    // select("*"): the station column arrives with migration 20261210000500; before that, station is undefined.
    const { data: alert, error: alertError } = await db().from("alerts").select("*").eq("id", p.alertId).maybeSingle();
    if (alertError) throw new Error(alertError.message);
    let query = db().from("order_lines").select("id").eq("order_id", p.orderId).eq("status", "ready");
    if (alert?.station) query = query.eq("station", alert.station);
    const { data, error } = await query;
    if (error) throw new Error(error.message);
    // Serving clears the alert in the database; acknowledging covers an alert whose items were already served.
    if (data?.length) await rpc("set_line_status", { p_staff_id: me.staffId, p_line_ids: data.map((l) => l.id), p_status: "served" });
    await rpc("acknowledge_alert", { p_staff_id: me.staffId, p_alert_id: p.alertId });
    return null;
  });
}

const pushSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});

/** W-03: this tablet's push subscription, tied to whoever is signed in on it now. */
export async function savePush(input: z.input<typeof pushSchema>) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(pushSchema, input);
    const { headers } = await import("next/headers");
    const { savePushSubscription } = await import("@/lib/push");
    await savePushSubscription(me.staffId, p, (await headers()).get("user-agent"));
    return null;
  });
}

/** Stops pushes to this tablet (on sign-out, so the next person's alerts don't go to the last one). */
export async function removePush(input: { endpoint: string }) {
  return attempt(async () => {
    await waiter();
    const p = parse(z.object({ endpoint: z.url().max(1000) }), input);
    const { removePushSubscription } = await import("@/lib/push");
    await removePushSubscription(p.endpoint);
    return null;
  });
}

const amount = z.number().finite().min(0).max(10_000_000);

/** W-09: the Stock page's list, fetched by the tablet itself (on open, on a `stock` ping and after an edit) rather than
 * on every refresh of the floor. */
export async function loadStock() {
  return attempt(async () => {
    await waiter();
    return getStock();
  });
}

/** W-09 / I-01: a delivery adds to an ingredient's count; a recount replaces it. */
export async function addStock(input: { ingredientId: string; amount: number; reason: "delivery" | "recount" }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ ingredientId: id, amount, reason: z.enum(["delivery", "recount"]) }), input);
    return Number(await rpc<number>("staff_add_stock", { p_staff_id: me.staffId, p_ingredient_id: p.ingredientId, p_amount: p.amount, p_reason: p.reason }));
  });
}

/** W-10 / I-03: the level that marks an ingredient low; null clears it. */
export async function setLowStock(input: { ingredientId: string; level: number | null }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ ingredientId: id, level: amount.nullable() }), input);
    await rpc("staff_set_low_stock", { p_staff_id: me.staffId, p_ingredient_id: p.ingredientId, p_level: p.level });
    return null;
  });
}

/** R-04 / W-11: the booked party has arrived. Clears Reserved, opens the table's shared tab and, if the table has no
 * waiter yet, makes it this waiter's. */
export async function seatReservation(input: { reservationId: string }) {
  return attempt(async () => {
    const me = await waiter();
    const p = parse(z.object({ reservationId: id }), input);
    await rpc("seat_reservation", { p_staff_id: me.staffId, p_reservation_id: p.reservationId });
    return null;
  });
}
