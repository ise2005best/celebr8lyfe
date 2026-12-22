import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Test-only access to the sample database, playing the staff side (waiter, bar) that has no screen yet.
// Reads keys from .env.local at run time; nothing is printed or committed.
try {
  process.loadEnvFile(".env.local");
} catch {
  // CI can provide the variables directly.
}

export const STAFF = {
  tobi: "00000000-0000-4000-a000-000000000001",
  chioma: "00000000-0000-4000-a000-000000000002",
  femi: "00000000-0000-4000-a000-000000000003",
  bisi: "00000000-0000-4000-a000-000000000004",
  kemi: "00000000-0000-4000-a000-000000000005",
  seyi: "00000000-0000-4000-a000-000000000006",
} as const;

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are needed (in .env.local)");
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

function must<T>(res: { data: T; error: { message: string } | null }, what: string): NonNullable<T> {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as NonNullable<T>; // void RPCs return null; callers that read data expect rows
}

export async function tableId(number: number): Promise<string> {
  return must(await db().from("tables").select("id").eq("number", number).single(), "table").id;
}

/** Leaves a table free: rejects waiting orders, pays off every open tab on the POS, then closes it. */
export async function resetTable(number: number) {
  const id = await tableId(number);
  // Bookings an earlier run left on the table (their alerts go with them). No table before migration 20261222000700.
  await db().from("reservations").delete().eq("table_id", id).like("guest_name", "E2E%");
  // A void left pending by an earlier run that stopped part way (even on a closed tab): declined, so its alert goes.
  const pending = must(
    await db().from("voids").select("id, order_lines!inner(orders!inner(tabs!inner(table_id)))").eq("status", "pending").eq("order_lines.orders.tabs.table_id", id),
    "voids",
  );
  for (const v of pending) must(await db().rpc("decide_void", { p_manager_id: STAFF.kemi, p_void_id: v.id, p_approve: false, p_note: "Test reset" }), "decline void");
  // Declining tells the waiter who asked; those notes are test noise.
  must(await db().from("alerts").update({ acknowledged_at: new Date().toISOString() }).is("acknowledged_at", null).like("message", "%Test reset%").select("id"), "clear reset alerts");
  // A call for the waiter left from an earlier run: one waits per table (22 Dec), so it would swallow the next call.
  must(await db().from("alerts").update({ acknowledged_at: new Date().toISOString() }).eq("table_id", id).eq("type", "help").is("acknowledged_at", null).select("id"), "clear help alerts");
  const tabs = must(await db().from("tabs").select("id").eq("table_id", id).eq("status", "open"), "tabs");
  for (const tab of tabs) {
    const waiting = must(await db().from("orders").select("id").eq("tab_id", tab.id).eq("status", "awaiting_confirmation"), "orders");
    for (const o of waiting) must(await db().rpc("confirm_first_order", { p_staff_id: STAFF.chioma, p_order_id: o.id, p_accept: false, p_reason: "Test reset" }), "reject");
    await waiterServesAll(tab.id); // a bill is paid only once everything on it is served
    const balance = Number(must(await db().rpc("tab_balance", { p_tab_id: tab.id }), "balance"));
    if (balance > 0) {
      must(
        await db().rpc("confirm_pos_payment", { p_staff_id: STAFF.chioma, p_tab_id: tab.id, p_order_id: null, p_amount_kobo: balance, p_reference: "E2E-RESET", p_method: "card", p_payer_guest_id: null }),
        "reset payment",
      );
    }
  }
  const still = must(await db().from("tables").select("status").eq("id", id).single(), "table").status;
  if (still !== "free") must(await db().rpc("close_table", { p_staff_id: STAFF.chioma, p_table_id: id }), "close table");
}

export async function openSharedTab(number: number) {
  const id = await tableId(number);
  const res = await db().from("tabs").select("id").eq("table_id", id).eq("type", "shared").eq("status", "open").maybeSingle();
  if (res.error) throw new Error(`shared tab: ${res.error.message}`);
  return res.data;
}

/** The waiter confirms (or rejects) every order waiting on a tab. */
export async function waiterConfirms(tabId: string, accept = true) {
  const waiting = must(await db().from("orders").select("id").eq("tab_id", tabId).eq("status", "awaiting_confirmation"), "orders");
  for (const o of waiting) must(await db().rpc("confirm_first_order", { p_staff_id: STAFF.chioma, p_order_id: o.id, p_accept: accept, p_reason: accept ? null : "Out of stock" }), "confirm");
  return waiting.length;
}

/** The bar starts preparing every sent bar line on a tab. */
export async function barStartsPreparing(tabId: string) {
  const lines = must(await db().from("order_lines").select("id, orders!inner(tab_id)").eq("orders.tab_id", tabId).eq("station", "bar").eq("status", "sent"), "lines");
  if (lines.length) must(await db().rpc("set_line_status", { p_staff_id: STAFF.femi, p_line_ids: lines.map((l) => l.id), p_status: "preparing" }), "preparing");
  return lines.length;
}

/** The waiter serves everything on a tab that hasn't reached the guest yet (sent, preparing or ready). */
export async function waiterServesAll(tabId: string) {
  const lines = must(
    await db().from("order_lines").select("id, orders!inner(tab_id)").eq("orders.tab_id", tabId).in("status", ["sent", "preparing", "ready"]),
    "lines",
  );
  if (lines.length) must(await db().rpc("set_line_status", { p_staff_id: STAFF.chioma, p_line_ids: lines.map((l) => l.id), p_status: "served" }), "served");
  return lines.length;
}

export async function tabBalance(tabId: string): Promise<number> {
  return Number(must(await db().rpc("tab_balance", { p_tab_id: tabId }), "balance"));
}

export async function payOnPos(tabId: string, amountKobo: number, reference: string) {
  must(await db().rpc("confirm_pos_payment", { p_staff_id: STAFF.chioma, p_tab_id: tabId, p_order_id: null, p_amount_kobo: amountKobo, p_reference: reference, p_method: "card", p_payer_guest_id: null }), "pos payment");
}

export async function openAlerts(tabId: string, type: string) {
  return must(await db().from("alerts").select("message").eq("tab_id", tabId).eq("type", type).is("acknowledged_at", null), "alerts");
}

export async function qrScanCount(token: string): Promise<number> {
  const { count, error } = await db().from("qr_scans").select("id", { count: "exact", head: true }).eq("qr_token", token);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Test guests are labelled sample data so the pre-launch sample cleanup removes them. */
export async function markTestGuestsSample(phones: string[]) {
  await db().from("guests").update({ is_sample: true }).in("phone", phones);
}

/**
 * Finishes a test guest's open kiosk orders so they don't pile up on the station screens: unpaid pay-at-the-bar
 * orders are paid on the POS, every line is made ready, then served (or collected at the bar).
 */
export async function finishTestKioskOrders(phones: string[], phonelessNames: string[] = []) {
  const { data: guests } = await db().from("guests").select("id").in("phone", phones);
  const { data: named } = phonelessNames.length ? await db().from("guests").select("id").is("phone", null).in("name", phonelessNames) : { data: [] };
  const ids = [...(guests ?? []), ...(named ?? [])].map((g) => g.id);
  if (!ids.length) return 0;
  const orders = must(
    await db()
      .from("orders")
      .select("id, pay_at_bar, order_lines(id, station, status), payments(status)")
      .eq("channel", "kiosk")
      .eq("status", "sent")
      .in("guest_id", ids),
    "kiosk orders",
  );
  for (const o of orders as { id: string; pay_at_bar: boolean; order_lines: { id: string; station: string; status: string }[]; payments: { status: string }[] }[]) {
    if (o.pay_at_bar && !o.payments.some((p) => p.status === "paid")) {
      const total = Number(must(await db().rpc("order_total", { p_order_id: o.id }), "total"));
      must(await db().rpc("confirm_pos_payment", { p_staff_id: STAFF.femi, p_tab_id: null, p_order_id: o.id, p_amount_kobo: total, p_reference: "E2E-CLEANUP", p_method: "card", p_payer_guest_id: null }), "cleanup payment");
    }
    for (const station of ["bar", "kitchen"] as const) {
      const open = o.order_lines.filter((l) => l.station === station && (l.status === "sent" || l.status === "preparing")).map((l) => l.id);
      if (open.length) must(await db().rpc("set_line_status", { p_staff_id: station === "bar" ? STAFF.femi : STAFF.bisi, p_line_ids: open, p_status: "ready" }), "ready");
    }
    const all = o.order_lines.filter((l) => l.status !== "removed" && l.status !== "voided").map((l) => l.id);
    if (all.length) must(await db().rpc("set_line_status", { p_staff_id: STAFF.chioma, p_line_ids: all, p_status: "served" }), "served");
  }
  // Ready alerts raised by the cleanup are for nobody.
  await db().from("alerts").update({ acknowledged_at: new Date().toISOString() }).in("order_id", orders.map((o: { id: string }) => o.id)).is("acknowledged_at", null);
  return orders.length;
}

/** Whether the live database knows an alert type yet (a migration may not be applied there). */
export async function hasAlertType(type: string): Promise<boolean> {
  const { error } = await db().from("alerts").select("id").eq("type", type).limit(1);
  return !error;
}

/** Whether the live database lets a guest join without a phone number yet (migration 20261217000100). */
export async function guestPhoneOptional(): Promise<boolean> {
  const { data, error } = await db().from("guests").insert({ phone: null, name: "E2E probe", is_sample: true }).select("id").single();
  if (error) return false;
  await db().from("guests").delete().eq("id", data.id);
  return true;
}

/** Migration 20261222000100 is applied: a guest can call the waiter from the table without joining a tab. */
export async function callWaiterAtTable(): Promise<boolean> {
  const { error } = await db().rpc("guest_call_waiter", { p_table_id: "00000000-0000-0000-0000-000000000000", p_guest_id: null });
  return !/Could not find the function/i.test(error?.message ?? "");
}

/** Unanswered alerts of one type at a table, with or without a tab. */
export async function openTableAlerts(number: number, type: string) {
  const id = await tableId(number);
  return must(await db().from("alerts").select("message, tab_id").eq("table_id", id).eq("type", type).is("acknowledged_at", null), "alerts");
}

/** Name-only test guests have no phone to find them by: label them sample data by name. */
export async function markNamedTestGuestsSample(names: string[]) {
  await db().from("guests").update({ is_sample: true }).is("phone", null).in("name", names);
}

/** Migration 20261222000700 is applied and Seyi, the sample reservation manager, exists. */
export async function reservationsReady(): Promise<boolean> {
  const { error } = await db().from("reservations").select("id").limit(1);
  if (error) return false;
  const { data } = await db().from("staff").select("id").eq("id", STAFF.seyi).maybeSingle();
  return Boolean(data);
}
