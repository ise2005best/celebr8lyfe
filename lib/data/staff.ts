import "server-only";
import { remainingShares, tableCharges, TABLE_CONSUMPTION_TAX_BPS, TABLE_SERVICE_FEE_BPS } from "@/lib/money";
import { mayExpire, RESERVED_BEFORE_MS } from "@/lib/data/reservations";
import { db } from "@/lib/supabase/server";
import type { LineStatus, OrderStatus, Station, StaffRole, TableStatus } from "@/lib/types";

// Data for the staff screens (waiter tablet, bar and kitchen). Each screen loads in one round of parallel queries,
// and bill totals use the same rounding as the database (lib/money tableCharges).

const OPTION_ORDER: Record<string, number> = { base: 0, flavour: 1, add_on: 2 };
const sortOptions = (opts: { option_name: string; option_type: string }[]) =>
  [...opts].sort((a, b) => (OPTION_ORDER[a.option_type] ?? 9) - (OPTION_ORDER[b.option_type] ?? 9)).map((o) => o.option_name);
const since = () => new Date(Date.now() - 16 * 60 * 60 * 1000).toISOString();
const one = <T,>(v: T | T[] | null | undefined): T | null => (Array.isArray(v) ? (v[0] ?? null) : (v ?? null));

function check(results: { error: { message: string } | null }[], what: string) {
  for (const r of results) if (r.error) throw new Error(`${what}: ${r.error.message}`);
}

export type StaffMember = { id: string; name: string; role: StaffRole };

/** Who can sign in on a screen: names only, never PINs. */
export async function getStaffFor(roles: StaffRole[]): Promise<StaffMember[]> {
  const { data, error } = await db().from("staff").select("id, name, role").eq("active", true).in("role", roles).order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as StaffMember[];
}

// ── Waiter tablet ────────────────────────────────────────────────────────────

export type FloorLine = {
  id: string;
  name: string;
  options: string[];
  quantity: number;
  unitPriceKobo: number;
  status: LineStatus;
  notes: string | null;
  station: Station;
  placedBy: string;
  voidPending: boolean;
};

export type FloorOrder = {
  id: string;
  number: number;
  status: OrderStatus;
  channel: "table" | "waiter";
  createdAt: string;
  rejectedReason: string | null;
  lines: FloorLine[];
};

export type FloorPayment = { id: string; amountKobo: number; method: string | null; reference: string; paidAt: string | null; payer: string | null };

export type FloorTab = {
  id: string;
  type: "shared" | "private";
  openedAt: string;
  guests: string[];
  orders: FloorOrder[];
  payments: FloorPayment[];
  subtotalKobo: number;
  serviceFeeKobo: number;
  consumptionTaxKobo: number;
  serviceFeeBps: number;
  consumptionTaxBps: number;
  totalKobo: number;
  paidKobo: number;
  balanceKobo: number;
  /** Set once guests asked to split equally: what each payer still to pay owes now. */
  splitAmounts: number[] | null;
  /** Bills of the split already paid (payments made since the split was chosen). */
  splitPaidCount: number;
  billRequested: boolean;
};

export type FloorTable = {
  id: string;
  number: number;
  section: string;
  status: TableStatus;
  assignedStaffId: string | null;
  assignedName: string | null;
  openedAt: string | null;
  tabs: FloorTab[];
  balanceKobo: number;
  guestCount: number;
  awaitingConfirmation: number;
  helpPending: boolean;
  newOrder: boolean;
  readyCount: number;
  /** R-04 / W-11: the booking holding the table now (from 2 hours before its time to 1 hour after), or else the
   * next one within 12 hours. Null when the reservations migration isn't applied yet. */
  reservation: FloorReservation | null;
};

export type FloorReservation = { id: string; guestName: string; partySize: number; startsAt: string; notes: string | null; holding: boolean };

export type StaffAlert = {
  id: string;
  type: "confirm_order" | "new_order" | "preparing" | "ready" | "help" | "bill_request" | "unpaid_kiosk" | "void_request" | "reservation";
  message: string;
  createdAt: string;
  tableId: string | null;
  tableNumber: number | null;
  orderId: string | null;
  tabId: string | null;
  targetStaffId: string | null;
};

export type PendingVoid = {
  id: string;
  itemName: string;
  quantity: number;
  amountKobo: number;
  reason: string;
  requestedBy: string | null;
  requestedAt: string;
  tableNumber: number | null;
  orderNumber: number | null;
};

export type UnpaidKioskOrder = {
  orderId: string;
  number: number;
  seat: string;
  guestName: string | null;
  totalKobo: number;
  createdAt: string;
  /** "Lagos Waters ×2", one per line still on the order. */
  items: string[];
  /** Where the bar is with it: every line made, any line started, or not started yet. */
  state: "made" | "preparing" | "sent";
};

export type WaiterView = { tables: FloorTable[]; alerts: StaffAlert[]; voids: PendingVoid[]; unpaidKiosk: UnpaidKioskOrder[] };

type LineRow = {
  id: string;
  item_name: string;
  quantity: number;
  unit_price_kobo: number;
  status: LineStatus;
  notes: string | null;
  station: Station;
  placed_by_guest_id: string | null;
  created_at: string;
  order_line_options: { option_name: string; option_type: string }[];
  voids: { status: string }[] | { status: string } | null;
};

type OrderRow = { id: string; order_number: number; status: OrderStatus; channel: "table" | "waiter"; created_at: string; rejected_reason: string | null; order_lines: LineRow[] };

type TabRow = {
  id: string;
  table_id: string;
  type: "shared" | "private";
  split_count: number | null;
  /** Arrives with migration 20261222000400; undefined before. */
  split_payments_before?: number;
  opened_at: string;
  service_fee_bps: number | null;
  consumption_tax_bps: number | null;
  tab_guests: { guest_id: string; joined_at: string; guests: { name: string } | { name: string }[] | null }[];
  orders: OrderRow[];
  payments: { id: string; amount_kobo: number; method: string | null; reference: string; paid_at: string | null; status: string; guests: { name: string } | { name: string }[] | null }[];
};

const counts = (o: { status: OrderStatus }) => o.status !== "rejected" && o.status !== "cancelled";

function buildTab(row: TabRow, billAlertTabs: Set<string>): FloorTab {
  const names = new Map<string, string>();
  for (const g of [...row.tab_guests].sort((a, b) => a.joined_at.localeCompare(b.joined_at))) names.set(g.guest_id, one(g.guests)?.name ?? "Guest");

  let subtotalKobo = 0;
  const orders: FloorOrder[] = [...row.orders]
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .map((o) => ({
      id: o.id,
      number: o.order_number,
      status: o.status,
      channel: o.channel,
      createdAt: o.created_at,
      rejectedReason: o.rejected_reason,
      lines: [...o.order_lines]
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
        .map((l) => {
          if (counts(o) && l.status !== "removed" && l.status !== "voided") subtotalKobo += l.unit_price_kobo * l.quantity;
          return {
            id: l.id,
            name: l.item_name,
            options: sortOptions(l.order_line_options),
            quantity: l.quantity,
            unitPriceKobo: l.unit_price_kobo,
            status: l.status,
            notes: l.notes,
            station: l.station,
            placedBy: l.placed_by_guest_id ? (names.get(l.placed_by_guest_id) ?? "Guest") : "Waiter",
            voidPending: one(l.voids)?.status === "pending",
          };
        }),
    }));

  const payments: FloorPayment[] = row.payments
    .filter((p) => p.status === "paid")
    .sort((a, b) => (a.paid_at ?? "").localeCompare(b.paid_at ?? ""))
    .map((p) => ({ id: p.id, amountKobo: p.amount_kobo, method: p.method, reference: p.reference, paidAt: p.paid_at, payer: one(p.guests)?.name ?? null }));
  const paidKobo = payments.reduce((s, p) => s + p.amountKobo, 0);
  // Bills of the split already paid: payments since the guests chose to split (migration 20261222000400; 0 before).
  const splitPaid = Math.max(0, payments.length - (row.split_payments_before ?? 0));
  const serviceFeeBps = row.service_fee_bps ?? TABLE_SERVICE_FEE_BPS;
  const consumptionTaxBps = row.consumption_tax_bps ?? TABLE_CONSUMPTION_TAX_BPS;
  const charges = tableCharges(subtotalKobo, serviceFeeBps, consumptionTaxBps);
  const balanceKobo = charges.totalKobo - paidKobo;

  return {
    id: row.id,
    type: row.type,
    openedAt: row.opened_at,
    guests: [...names.values()],
    orders,
    payments,
    subtotalKobo,
    serviceFeeKobo: charges.serviceFeeKobo,
    consumptionTaxKobo: charges.consumptionTaxKobo,
    serviceFeeBps,
    consumptionTaxBps,
    totalKobo: charges.totalKobo,
    paidKobo,
    balanceKobo,
    splitPaidCount: splitPaid,
    splitAmounts: remainingShares(balanceKobo, row.split_count, splitPaid),
    billRequested: billAlertTabs.has(row.id),
  };
}

/** Everything the waiter tablet shows: the floor, open tabs with their orders, the alert tray, voids and unpaid kiosk orders. */
export async function getWaiterView(): Promise<WaiterView> {
  const supabase = db();
  const reservationsNow = new Date().toISOString();
  const [tablesRes, tabsRes, alertsRes, voidsRes, kioskRes, reservationsRes] = await Promise.all([
    supabase.from("tables").select("id, number, section, status, assigned_staff_id, opened_at, staff:assigned_staff_id(name)").order("number"),
    supabase
      .from("tabs")
      .select(
        "*, tab_guests(guest_id, joined_at, guests(name)), orders(id, order_number, status, channel, created_at, rejected_reason, order_lines(id, item_name, quantity, unit_price_kobo, status, notes, station, placed_by_guest_id, created_at, order_line_options(option_name, option_type), voids(status))), payments(id, amount_kobo, method, reference, paid_at, status, guests(name))",
      )
      .eq("status", "open"),
    supabase
      .from("alerts")
      .select("id, type, message, created_at, table_id, order_id, tab_id, target_staff_id, tables(number), orders(status)")
      .is("acknowledged_at", null)
      .gte("created_at", since())
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("voids")
      .select("id, reason, requested_at, requested:staff!voids_requested_by_staff_id_fkey(name), order_lines(item_name, quantity, unit_price_kobo, orders(order_number, tabs(tables(number))))")
      .eq("status", "pending")
      .order("requested_at"),
    supabase
      .from("orders")
      .select("id, order_number, seat, created_at, status, guests(name), order_lines(item_name, unit_price_kobo, quantity, status, created_at), payments(status)")
      .eq("channel", "kiosk")
      .eq("pay_at_bar", true)
      .in("status", ["sent", "completed"])
      .gte("created_at", since())
      .order("created_at"),
    // Live bookings up to 12 hours ahead. One past its time stays while its table is occupied (its party is waiting
    // for the guests before to leave), so look back 12 hours too; the database releases no-shows.
    supabase
      .from("reservations")
      .select("id, table_id, guest_name, party_size, starts_at, notes")
      .eq("status", "booked")
      .gte("starts_at", new Date(Date.parse(reservationsNow) - 12 * 60 * 60 * 1000).toISOString())
      .lte("starts_at", new Date(Date.parse(reservationsNow) + 12 * 60 * 60 * 1000).toISOString())
      .order("starts_at"),
  ]);
  check([tablesRes, tabsRes, alertsRes, voidsRes, kioskRes], "Floor load failed");

  // Only when a booking is past its hour: marking a no-show pings the floor, which loads again without it.
  if (!reservationsRes.error && mayExpire(reservationsRes.data ?? [])) await supabase.rpc("expire_reservations");

  const reservationByTable = new Map<string, FloorReservation>();
  for (const r of reservationsRes.error ? [] : (reservationsRes.data ?? [])) {
    if (reservationByTable.has(r.table_id)) continue;
    const at = Date.parse(r.starts_at);
    const now = Date.parse(reservationsNow);
    reservationByTable.set(r.table_id, { id: r.id, guestName: r.guest_name, partySize: r.party_size, startsAt: r.starts_at, notes: r.notes, holding: now >= at - RESERVED_BEFORE_MS });
  }

  const alerts: StaffAlert[] = (alertsRes.data ?? []).map((a) => ({
    id: a.id,
    type: a.type,
    message: a.message,
    createdAt: a.created_at,
    tableId: a.table_id,
    tableNumber: one(a.tables as { number: number } | { number: number }[] | null)?.number ?? null,
    orderId: a.order_id,
    tabId: a.tab_id,
    targetStaffId: a.target_staff_id,
  }));
  // Guest alerts about a tab that has since closed (paid, or the table was reset) no longer need anyone.
  const openTabIds = new Set(((tabsRes.data ?? []) as { id: string }[]).map((t) => t.id));
  // A new-order or being-prepared alert no longer matters once that order is finished (served, voided or cancelled).
  const staleNewOrders = new Set(
    (alertsRes.data ?? [])
      .filter((a) => (a.type === "new_order" || a.type === "preparing") && one(a.orders as { status: string } | { status: string }[] | null)?.status !== "sent")
      .map((a) => a.id),
  );
  const live = alerts.filter((a) => !staleNewOrders.has(a.id) && (!a.tabId || openTabIds.has(a.tabId) || a.type === "void_request"));
  alerts.splice(0, alerts.length, ...live);
  const billAlertTabs = new Set(alerts.filter((a) => a.type === "bill_request" && a.tabId).map((a) => a.tabId!));

  const tabsByTable = new Map<string, FloorTab[]>();
  for (const row of (tabsRes.data ?? []) as unknown as TabRow[]) {
    const tab = buildTab(row, billAlertTabs);
    tabsByTable.set(row.table_id, [...(tabsByTable.get(row.table_id) ?? []), tab]);
  }

  const tables: FloorTable[] = (tablesRes.data ?? []).map((t) => {
    const tabs = (tabsByTable.get(t.id) ?? []).sort((a, b) => (a.type === b.type ? a.openedAt.localeCompare(b.openedAt) : a.type === "shared" ? -1 : 1));
    const lines = tabs.flatMap((tab) => tab.orders.filter((o) => o.status === "sent").flatMap((o) => o.lines));
    const tableAlerts = alerts.filter((a) => a.tableId === t.id);
    return {
      id: t.id,
      number: t.number,
      section: t.section,
      status: t.status,
      assignedStaffId: t.assigned_staff_id,
      assignedName: one(t.staff as { name: string } | { name: string }[] | null)?.name ?? null,
      openedAt: t.opened_at,
      tabs,
      balanceKobo: tabs.reduce((s, tab) => s + tab.balanceKobo, 0),
      guestCount: new Set(tabs.flatMap((tab) => tab.guests)).size,
      awaitingConfirmation: tabs.reduce((s, tab) => s + tab.orders.filter((o) => o.status === "awaiting_confirmation").length, 0),
      helpPending: tableAlerts.some((a) => a.type === "help"),
      newOrder: tableAlerts.some((a) => a.type === "new_order"),
      readyCount: lines.filter((l) => l.status === "ready").length,
      reservation: reservationByTable.get(t.id) ?? null,
    };
  });

  type VoidRow = {
    id: string;
    reason: string;
    requested_at: string;
    requested: { name: string } | { name: string }[] | null;
    order_lines: { item_name: string; quantity: number; unit_price_kobo: number; orders: { order_number: number; tabs: { tables: { number: number } | null } | null } | null } | null;
  };
  const voids: PendingVoid[] = ((voidsRes.data ?? []) as unknown as VoidRow[]).map((v) => {
    const line = one(v.order_lines);
    const order = one(line?.orders);
    return {
      id: v.id,
      itemName: line?.item_name ?? "Item",
      quantity: line?.quantity ?? 1,
      amountKobo: (line?.unit_price_kobo ?? 0) * (line?.quantity ?? 1),
      reason: v.reason,
      requestedBy: one(v.requested)?.name ?? null,
      requestedAt: v.requested_at,
      tableNumber: one(one(order?.tabs)?.tables)?.number ?? null,
      orderNumber: order?.order_number ?? null,
    };
  });

  type KioskLine = { item_name: string; unit_price_kobo: number; quantity: number; status: LineStatus; created_at: string };
  const unpaidKiosk: UnpaidKioskOrder[] = (kioskRes.data ?? [])
    .filter((o) => !(o.payments ?? []).some((p: { status: string }) => p.status === "paid"))
    .map((o) => {
      const lines = ((o.order_lines ?? []) as KioskLine[])
        .filter((l) => l.status !== "removed" && l.status !== "voided")
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      const made = lines.length > 0 && lines.every((l) => l.status === "ready" || l.status === "served" || l.status === "collected");
      return {
        orderId: o.id,
        number: o.order_number,
        seat: o.seat ?? "bar",
        guestName: one(o.guests as { name: string } | { name: string }[] | null)?.name ?? null,
        totalKobo: lines.reduce((s, l) => s + l.unit_price_kobo * l.quantity, 0),
        createdAt: o.created_at,
        items: lines.map((l) => `${l.item_name} ×${l.quantity}`),
        state: made ? "made" : lines.some((l) => l.status !== "sent") ? "preparing" : "sent",
      };
    });

  return { tables, alerts, voids, unpaidKiosk };
}

// ── Bar and kitchen ──────────────────────────────────────────────────────────

export type TicketLine = { id: string; name: string; options: string[]; quantity: number; notes: string | null; status: LineStatus };

export type Ticket = {
  orderId: string;
  number: number;
  /** "Table 5", "Kiosk · at the bar", "Kiosk · Table 3" */
  source: string;
  channel: "kiosk" | "table" | "waiter";
  guestName: string | null;
  /** When the order reached the station: confirmed by the waiter, paid at the kiosk, or placed. */
  sentAt: string;
  unpaidKobo: number | null;
  lines: TicketLine[];
};

export type Pickup = { orderId: string; number: number; guestName: string | null; readyAt: string; lines: TicketLine[] };

/** B-05: an ingredient this station uses that has reached its low-stock level, or run out. */
export type LowStock = {
  id: string;
  name: string;
  unit: "ml" | "g" | "piece";
  stock: number;
  lowAt: number | null;
  /** "out": at zero, or too little left to make one more of an item this station makes (it's sold out on the menus). */
  state: "low" | "out";
  /** This station's items the shortage has made sold out on the menus (I-04), for "… are now sold out on the kiosk and tables". */
  soldOut: string[];
};
export type StationView = { tickets: Ticket[]; pickups: Pickup[]; lowStock: LowStock[] };

type StationLineRow = {
  id: string;
  item_name: string;
  quantity: number;
  status: LineStatus;
  notes: string | null;
  created_at: string;
  ready_at: string | null;
  order_line_options: { option_name: string; option_type: string }[];
  orders: {
    id: string;
    order_number: number;
    channel: "kiosk" | "table" | "waiter";
    status: OrderStatus;
    seat: string | null;
    pay_at_bar: boolean;
    created_at: string;
    confirmed_at: string | null;
    guests: { name: string } | null;
    tabs: { status: string; tables: { number: number } | null } | null;
    payments: { status: string; paid_at: string | null }[];
  };
};

/** A station's open tickets (oldest first) and, at the bar, kiosk orders waiting to be collected. No recipes. */
export async function getStationView(station: Station): Promise<StationView> {
  const supabase = db();
  const [linesRes, unpaidRes, lowStock] = await Promise.all([
    supabase
      .from("order_lines")
      .select(
        "id, item_name, quantity, status, notes, created_at, ready_at, order_line_options(option_name, option_type), orders!inner(id, order_number, channel, status, seat, pay_at_bar, created_at, confirmed_at, guests(name), tabs(status, tables(number)), payments(status, paid_at))",
      )
      .eq("station", station)
      .in("status", ["sent", "preparing", "ready"])
      .eq("orders.status", "sent")
      .gte("orders.created_at", since())
      .order("created_at"),
    station === "bar"
      ? supabase
          .from("orders")
          .select("id, order_lines(unit_price_kobo, quantity, status), payments(status)")
          .eq("channel", "kiosk")
          .eq("pay_at_bar", true)
          .eq("status", "sent")
      : Promise.resolve({ data: [], error: null }),
    getLowStock(station),
  ]);
  check([linesRes, unpaidRes], "Station load failed");

  const unpaid = new Map<string, number>();
  for (const o of (unpaidRes.data ?? []) as { id: string; order_lines: { unit_price_kobo: number; quantity: number; status: string }[]; payments: { status: string }[] }[]) {
    if (o.payments.some((p) => p.status === "paid")) continue;
    unpaid.set(o.id, o.order_lines.filter((l) => l.status !== "removed" && l.status !== "voided").reduce((s, l) => s + l.unit_price_kobo * l.quantity, 0));
  }

  const tickets = new Map<string, Ticket>();
  const pickups = new Map<string, Pickup>();
  for (const row of (linesRes.data ?? []) as unknown as StationLineRow[]) {
    const o = row.orders;
    const line: TicketLine = { id: row.id, name: row.item_name, options: sortOptions(row.order_line_options), quantity: row.quantity, notes: row.notes, status: row.status };
    const guestName = one(o.guests)?.name ?? null;
    const atBar = o.channel === "kiosk" && o.seat === "bar";
    // A table order whose tab has closed (paid, or reset) no longer needs making.
    if (o.channel !== "kiosk" && one(o.tabs)?.status !== "open") continue;

    // Ready lines leave the station, except kiosk drinks the guest collects at the bar.
    if (row.status === "ready" && atBar && station === "bar") {
      const p = pickups.get(o.id) ?? { orderId: o.id, number: o.order_number, guestName, readyAt: row.ready_at ?? row.created_at, lines: [] };
      p.lines.push(line);
      pickups.set(o.id, p);
      continue;
    }

    const paidAt = o.payments.filter((p) => p.status === "paid" && p.paid_at).map((p) => p.paid_at!).sort().pop();
    const sentAt = o.channel === "kiosk" ? (o.pay_at_bar ? o.created_at : (paidAt ?? o.created_at)) : (o.confirmed_at ?? o.created_at);
    const source = o.channel === "kiosk" ? (atBar ? "Kiosk · at the bar" : `Kiosk · Table ${o.seat}`) : `Table ${one(one(o.tabs)?.tables)?.number ?? "?"}`;
    const t = tickets.get(o.id) ?? { orderId: o.id, number: o.order_number, source, channel: o.channel, guestName, sentAt, unpaidKobo: unpaid.get(o.id) ?? null, lines: [] };
    t.lines.push(line);
    tickets.set(o.id, t);
  }

  // A ticket stays until every line on it is ready; fully ready tickets have left for the waiter.
  const open = [...tickets.values()].filter((t) => t.lines.some((l) => l.status === "sent" || l.status === "preparing"));
  return {
    tickets: open.sort((a, b) => a.sentAt.localeCompare(b.sentAt)),
    pickups: [...pickups.values()].sort((a, b) => a.readyAt.localeCompare(b.readyAt)),
    lowStock,
  };
}

/**
 * B-05 / I-03 / I-04: ingredients at or below their low-stock level, or out, that this station uses: the bar sees what
 * its drinks and Create Your Drink choices use, the kitchen what its dishes use. An ingredient in no recipe shows at
 * both. An ingredient counts as out as soon as it can't cover one more of an item this station makes, even with some
 * left (30 ml of gin when a Negroni takes 50): that item is sold out on the menus, and the station is told. Out first.
 * Empty on a database without the inventory tables yet.
 */
async function getLowStock(station: Station): Promise<LowStock[]> {
  const supabase = db();
  const [ingRes, recipeRes] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit, stock, low_stock_at"),
    supabase.from("recipe_lines").select("ingredient_id, drink_option_id, quantity, menu_items(name, available, station, menu_sections(default_station)), drink_options(name, available)"),
  ]);
  if (ingRes.error || recipeRes.error) return [];
  type ItemRow = { name: string; available: boolean; station: Station | null; menu_sections: { default_station: Station } | { default_station: Station }[] | null };
  type OptionRow = { name: string; available: boolean };
  const stockOf = new Map((ingRes.data ?? []).map((i) => [i.id as string, Number(i.stock)]));
  const used = new Map<string, Set<Station>>();
  const soldOut = new Map<string, string[]>();
  for (const r of recipeRes.data ?? []) {
    const item = one(r.menu_items as ItemRow | ItemRow[] | null);
    const option = one(r.drink_options as OptionRow | OptionRow[] | null);
    const shown = item?.available ? item.name : option?.available ? `Create Your Drink: ${option.name}` : null;
    const where: Station = r.drink_option_id ? "bar" : (item?.station ?? one(item?.menu_sections ?? null)?.default_station ?? "bar");
    if (shown && where === station && (stockOf.get(r.ingredient_id as string) ?? 0) < Number(r.quantity)) {
      const names = soldOut.get(r.ingredient_id as string) ?? [];
      if (!names.includes(shown)) soldOut.set(r.ingredient_id as string, [...names, shown]);
    }
    const set = used.get(r.ingredient_id as string) ?? new Set<Station>();
    set.add(where);
    used.set(r.ingredient_id as string, set);
  }
  return (ingRes.data ?? [])
    .flatMap((i): LowStock[] => {
      const stock = Number(i.stock);
      const lowAt = i.low_stock_at === null ? null : Number(i.low_stock_at);
      const short = soldOut.get(i.id as string) ?? [];
      const state = stock <= 0 || short.length > 0 ? "out" : lowAt !== null && stock <= lowAt ? "low" : null;
      const stations = used.get(i.id as string);
      if (!state || (stations && !stations.has(station))) return [];
      return [{ id: i.id as string, name: i.name as string, unit: i.unit as LowStock["unit"], stock, lowAt, state, soldOut: short }];
    })
    .sort((a, b) => (a.state === b.state ? a.name.localeCompare(b.name) : a.state === "out" ? -1 : 1));
}

// ── Stock (M2: W-09, W-10) ───────────────────────────────────────────────────

export type StockState = "ok" | "low" | "out";
export type StockItem = {
  id: string;
  name: string;
  unit: "ml" | "g" | "piece";
  stock: number;
  lowAt: number | null;
  state: StockState;
  /** The screens whose items use it (Create Your Drink choices count as bar). Empty when no recipe uses it. */
  stations: Station[];
  /** The latest change: who made it (a waiter, or an order), and when. */
  last: { reason: string; by: string | null; at: string } | null;
};

/** Ingredients with their counts, low and sold out first. Null until the 20 Dec inventory migration is applied. */
export async function getStock(): Promise<StockItem[] | null> {
  const supabase = db();
  const [ingRes, movRes, recipeRes] = await Promise.all([
    supabase.from("ingredients").select("id, name, unit, stock, low_stock_at").order("name"),
    supabase.from("stock_movements").select("ingredient_id, reason, created_at, staff(name)").order("created_at", { ascending: false }).limit(500),
    supabase.from("recipe_lines").select("ingredient_id, drink_option_id, menu_items(station, menu_sections(default_station))"),
  ]);
  // The tables aren't there yet on a database without the migration: the screen says so instead of failing.
  if (ingRes.error && /ingredients|42P01|PGRST205/.test(`${ingRes.error.message} ${(ingRes.error as { code?: string }).code ?? ""}`)) return null;
  check([ingRes, movRes, recipeRes], "stock");

  type ItemRow = { station: Station | null; menu_sections: { default_station: Station } | { default_station: Station }[] | null };
  const used = new Map<string, Set<Station>>();
  for (const r of recipeRes.data ?? []) {
    const item = one(r.menu_items as ItemRow | ItemRow[] | null);
    const where: Station = r.drink_option_id ? "bar" : (item?.station ?? one(item?.menu_sections ?? null)?.default_station ?? "bar");
    used.set(r.ingredient_id, (used.get(r.ingredient_id) ?? new Set<Station>()).add(where));
  }

  const last = new Map<string, StockItem["last"]>();
  for (const m of movRes.data ?? []) {
    if (!last.has(m.ingredient_id)) last.set(m.ingredient_id, { reason: m.reason, by: one(m.staff as { name: string } | { name: string }[] | null)?.name ?? null, at: m.created_at });
  }
  const rank: Record<StockState, number> = { out: 0, low: 1, ok: 2 };
  return (ingRes.data ?? [])
    .map((i) => {
      const stock = Number(i.stock);
      const lowAt = i.low_stock_at === null ? null : Number(i.low_stock_at);
      const state: StockState = stock <= 0 ? "out" : lowAt !== null && stock <= lowAt ? "low" : "ok";
      return { id: i.id, name: i.name, unit: i.unit as StockItem["unit"], stock, lowAt, state, stations: (["bar", "kitchen"] as const).filter((st) => used.get(i.id)?.has(st)), last: last.get(i.id) ?? null };
    })
    .sort((a, b) => rank[a.state] - rank[b.state] || a.name.localeCompare(b.name));
}
