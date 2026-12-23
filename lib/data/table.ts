import "server-only";
import { remainingShares, tableCharges, TABLE_CONSUMPTION_TAX_BPS, TABLE_SERVICE_FEE_BPS } from "@/lib/money";
import { RELEASE_AFTER_MS, RESERVED_BEFORE_MS } from "@/lib/data/reservations";
import { db } from "@/lib/supabase/server";
import type { LineStatus, OrderStatus, Station, TableStatus } from "@/lib/types";

/** waiterName: the table's own waiter, named on the guest's screens ("Tunde will confirm it"). reservedAt: the
 * booked time while a booking holds the free table (R-06), from 2 hours before it until the party is seated, the
 * booking is cancelled, or 1 hour after it. */
export type TableInfo = { id: string; number: number; section: string; status: TableStatus; waiterName: string | null; reservedAt: string | null };

/** Someone at the table has called the waiter and they haven't answered yet (T-06): the phone shows "Waiter is coming". */
export async function tableHelpPending(tableId: string): Promise<boolean> {
  const { count, error } = await db().from("alerts").select("id", { count: "exact", head: true }).eq("table_id", tableId).eq("type", "help").is("acknowledged_at", null);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

/** The table behind a QR token. The token is random and never contains the table number. */
export async function getTableByToken(token: string): Promise<TableInfo | null> {
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(token)) return null;
  const { data, error } = await db().from("tables").select("id, number, section, status, staff:assigned_staff_id(name)").eq("qr_token", token).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const waiter = data.staff as unknown as { name: string } | null;
  return { id: data.id, number: data.number, section: data.section, status: data.status, waiterName: waiter?.name ?? null, reservedAt: data.status === "free" ? await reservedAt(data.id) : null };
}

/** The booking holding the table now, if any. Until migration 20261222000700 is applied there are no bookings. */
async function reservedAt(tableId: string): Promise<string | null> {
  const now = Date.now();
  const { data, error } = await db()
    .from("reservations")
    .select("starts_at")
    .eq("table_id", tableId)
    .eq("status", "booked")
    .gte("starts_at", new Date(now - RELEASE_AFTER_MS).toISOString())
    .lte("starts_at", new Date(now + RESERVED_BEFORE_MS).toISOString())
    .order("starts_at")
    .limit(1)
    .maybeSingle();
  return error || !data ? null : (data.starts_at as string);
}

export type TabLine = {
  id: string;
  name: string;
  options: string[];
  quantity: number;
  unitPriceKobo: number;
  status: LineStatus;
  notes: string | null;
  station: Station;
  placedBy: string | null;
  mine: boolean;
  /** The menu item's photo (none for Create Your Drink). */
  photo: string | null;
  /** The guest can still take it off: they placed it and no station has started it. */
  removable: boolean;
  voidPending: boolean;
};

/** confirmed: a waiter confirmed it (the table's first order); later orders go straight to the stations. */
export type TabOrder = { id: string; number: number; status: OrderStatus; rejectedReason: string | null; createdAt: string; confirmed: boolean; lines: TabLine[] };

/** No POS reference: it is for staff only and never sent to the guest's phone (22 Dec). */
export type TabPayment = { id: string; amountKobo: number; method: string | null; paidAt: string | null; payer: string | null };

export type TabView = {
  tabId: string;
  type: "shared" | "private";
  status: "open" | "closed";
  splitCount: number | null;
  /** Bills of the split already paid (payments made since the split was chosen). */
  splitPaidCount: number;
  me: { guestId: string; name: string };
  others: string[];
  orders: TabOrder[];
  payments: TabPayment[];
  /** Items before charges. */
  subtotalKobo: number;
  serviceFeeKobo: number;
  consumptionTaxKobo: number;
  serviceFeeBps: number;
  consumptionTaxBps: number;
  /** Subtotal + service fee + consumption tax. */
  totalKobo: number;
  paidKobo: number;
  balanceKobo: number;
  /** Set once the guests asked to split equally: what each payer still to pay owes now (same as the waiter sees). */
  splitAmounts: number[] | null;
  billRequested: boolean;
  /** Someone at the table called the waiter, who hasn't answered yet. */
  helpPending: boolean;
  /** The table's first order is waiting for the waiter (on any tab at the table): no more orders or paying yet. */
  awaitingConfirmation: boolean;
  /** Everything on this tab has reached the guest, so it can be paid. */
  allServed: boolean;
};

type LineRow = {
  id: string;
  item_name: string;
  quantity: number;
  unit_price_kobo: number;
  status: LineStatus;
  notes: string | null;
  station: Station;
  placed_by_guest_id: string | null;
  order_line_options: { option_name: string; option_type: string }[];
  menu_items: { photo_public_id: string | null } | { photo_public_id: string | null }[] | null;
  voids: { status: string }[] | { status: string } | null;
};

const OPTION_ORDER: Record<string, number> = { base: 0, flavour: 1, add_on: 2 };

/**
 * The guest's own tab at this table: the one they joined most recently today. Guests only ever see their own tab
 * (a shared tab shows everyone's items on it, labelled by name). A closed tab is still returned for its receipt.
 */
export async function getGuestTab(table: TableInfo, guestId: string): Promise<TabView | null> {
  const supabase = db();
  const since = new Date(Date.now() - 16 * 60 * 60 * 1000).toISOString();

  const { data: membership, error: mErr } = await supabase
    .from("tab_guests")
    .select("tab_id, joined_at, tabs!inner(*)")
    .eq("guest_id", guestId)
    .eq("tabs.table_id", table.id)
    .gte("joined_at", since)
    .order("joined_at", { ascending: false });
  if (mErr) throw new Error(mErr.message);

  // Rates are read with a fallback so the page still works before the charges migration is applied.
  type Tab = { id: string; type: "shared" | "private"; status: "open" | "closed"; split_count: number | null; split_payments_before?: number; service_fee_bps?: number; consumption_tax_bps?: number };
  const tabs = (membership ?? []).map((m) => m.tabs as unknown as Tab);
  // Prefer an open tab; fall back to the latest closed one so the guest can see their receipt.
  const tab = tabs.find((t) => t.status === "open") ?? tabs[0];
  if (!tab) return null;

  const [guestsRes, ordersRes, paymentsRes, alertsRes, waitingRes] = await Promise.all([
    supabase.from("tab_guests").select("guest_id, joined_at, guests(name)").eq("tab_id", tab.id).order("joined_at"),
    supabase
      .from("orders")
      .select(
        "id, order_number, status, rejected_reason, created_at, confirmed_at, order_lines(id, item_name, quantity, unit_price_kobo, status, notes, station, placed_by_guest_id, created_at, order_line_options(option_name, option_type), menu_items(photo_public_id), voids(status))",
      )
      .eq("tab_id", tab.id)
      .order("created_at", { ascending: true }),
    supabase.from("payments").select("id, amount_kobo, method, paid_at, status, guests(name)").eq("tab_id", tab.id).eq("status", "paid").order("paid_at"),
    // A bill request belongs to this tab; a call for the waiter belongs to the table (anyone at it may have called).
    supabase.from("alerts").select("type").is("acknowledged_at", null).or(`and(tab_id.eq.${tab.id},type.eq.bill_request),and(table_id.eq.${table.id},type.eq.help)`),
    // The first order may be on another guest's tab at this table: it holds up everyone (agreed 10 Dec).
    supabase
      .from("orders")
      .select("id, tabs!inner(table_id, status)")
      .eq("status", "awaiting_confirmation")
      .eq("tabs.table_id", table.id)
      .eq("tabs.status", "open")
      .limit(1),
  ]);
  for (const r of [guestsRes, ordersRes, paymentsRes, alertsRes, waitingRes]) if (r.error) throw new Error(r.error.message);

  const names = new Map<string, string>();
  for (const g of guestsRes.data ?? []) names.set(g.guest_id, (g.guests as unknown as { name: string } | null)?.name ?? "Guest");
  const meName = names.get(guestId) ?? "You";

  let subtotalKobo = 0;
  const orders: TabOrder[] = (ordersRes.data ?? []).map((o) => {
    const counts = o.status !== "rejected" && o.status !== "cancelled";
    const lines = ((o.order_lines ?? []) as unknown as LineRow[])
      .map((l): TabLine => {
        const v = Array.isArray(l.voids) ? l.voids[0] : l.voids;
        const mine = l.placed_by_guest_id === guestId;
        if (counts && l.status !== "removed" && l.status !== "voided") subtotalKobo += l.unit_price_kobo * l.quantity;
        return {
          id: l.id,
          name: l.item_name,
          options: [...l.order_line_options].sort((a, b) => (OPTION_ORDER[a.option_type] ?? 9) - (OPTION_ORDER[b.option_type] ?? 9)).map((x) => x.option_name),
          quantity: l.quantity,
          unitPriceKobo: l.unit_price_kobo,
          status: l.status,
          notes: l.notes,
          station: l.station,
          placedBy: l.placed_by_guest_id ? (names.get(l.placed_by_guest_id) ?? "Guest") : "Your waiter",
          mine,
          photo: (Array.isArray(l.menu_items) ? l.menu_items[0] : l.menu_items)?.photo_public_id ?? null,
          // Guests can take an item off only while the first order waits for the waiter (agreed 10 Dec).
          removable: mine && l.status === "sent" && o.status === "awaiting_confirmation" && tab.status === "open",
          voidPending: v?.status === "pending",
        };
      });
    return { id: o.id, number: o.order_number, status: o.status, rejectedReason: o.rejected_reason, createdAt: o.created_at, confirmed: Boolean(o.confirmed_at), lines };
  });

  const payments: TabPayment[] = (paymentsRes.data ?? []).map((p) => ({
    id: p.id,
    amountKobo: p.amount_kobo,
    method: p.method,
    paidAt: p.paid_at,
    payer: (p.guests as unknown as { name: string } | null)?.name ?? null,
  }));
  const paidKobo = payments.reduce((s, p) => s + p.amountKobo, 0);
  const serviceFeeBps = tab.service_fee_bps ?? TABLE_SERVICE_FEE_BPS;
  const consumptionTaxBps = tab.consumption_tax_bps ?? TABLE_CONSUMPTION_TAX_BPS;
  const charges = tableCharges(subtotalKobo, serviceFeeBps, consumptionTaxBps);
  const alertTypes = new Set((alertsRes.data ?? []).map((a) => a.type));
  // Bills of the split already paid: payments since the guests chose to split (migration 20261222000400; 0 before).
  const splitPaid = Math.max(0, payments.length - (tab.split_payments_before ?? 0));
  const liveLines = orders.flatMap((o) => o.lines).filter((l) => l.status !== "removed" && l.status !== "voided");

  return {
    tabId: tab.id,
    type: tab.type,
    status: tab.status,
    splitCount: tab.split_count,
    splitPaidCount: splitPaid,
    me: { guestId, name: meName },
    others: [...names.entries()].filter(([id]) => id !== guestId).map(([, n]) => n),
    orders,
    payments,
    subtotalKobo,
    serviceFeeKobo: charges.serviceFeeKobo,
    consumptionTaxKobo: charges.consumptionTaxKobo,
    serviceFeeBps,
    consumptionTaxBps,
    totalKobo: charges.totalKobo,
    paidKobo,
    balanceKobo: charges.totalKobo - paidKobo,
    splitAmounts: remainingShares(charges.totalKobo - paidKobo, tab.split_count, splitPaid),
    billRequested: tab.status === "open" && (alertTypes.has("bill_request") || (table.status === "bill_requested" && tab.split_count !== null)),
    helpPending: alertTypes.has("help"),
    awaitingConfirmation: (waitingRes.data ?? []).length > 0,
    allServed: liveLines.length > 0 && liveLines.every((l) => l.status === "served" || l.status === "collected"),
  };
}
