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
  const tabs = must(await db().from("tabs").select("id").eq("table_id", id).eq("status", "open"), "tabs");
  for (const tab of tabs) {
    const waiting = must(await db().from("orders").select("id").eq("tab_id", tab.id).eq("status", "awaiting_confirmation"), "orders");
    for (const o of waiting) must(await db().rpc("confirm_first_order", { p_staff_id: STAFF.chioma, p_order_id: o.id, p_accept: false, p_reason: "Test reset" }), "reject");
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
