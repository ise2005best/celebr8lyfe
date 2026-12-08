import "server-only";
import { db } from "@/lib/supabase/server";

export type KioskReceiptLine = { name: string; options: string[]; quantity: number; unitPriceKobo: number };

export type KioskOrderView = {
  orderId: string;
  orderNumber: number;
  seat: string;
  state: "awaiting_payment" | "paid" | "pay_at_bar" | "cancelled";
  lines: KioskReceiptLine[];
  subtotalKobo: number;
  serviceChargeKobo: number;
  method: string | null;
  reference: string | null;
  paidAt: string | null;
  createdAt: string;
};

/** The kiosk's view of one of its orders: enough to drive the payment screen and show the receipt. */
export async function getKioskOrder(orderId: string): Promise<KioskOrderView | null> {
  const { data: order, error } = await db()
    .from("orders")
    .select(
      "id, order_number, seat, status, pay_at_bar, created_at, order_lines(item_name, quantity, unit_price_kobo, status, order_line_options(option_name)), payments(status, channel, method, reference, amount_kobo, service_charge_kobo, paid_at)",
    )
    .eq("id", orderId)
    .eq("channel", "kiosk")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!order) return null;

  type Pay = { status: string; channel: string; method: string | null; reference: string; amount_kobo: number; service_charge_kobo: number; paid_at: string | null };
  const payments = (order.payments ?? []) as Pay[];
  const paid = payments.find((p) => p.status === "paid");
  const paystack = payments.find((p) => p.channel === "paystack");
  const lines = ((order.order_lines ?? []) as Array<{
    item_name: string;
    quantity: number;
    unit_price_kobo: number;
    status: string;
    order_line_options: { option_name: string }[];
  }>)
    .filter((l) => l.status !== "removed" && l.status !== "voided")
    .map((l) => ({ name: l.item_name, options: l.order_line_options.map((o) => o.option_name), quantity: l.quantity, unitPriceKobo: l.unit_price_kobo }));

  let state: KioskOrderView["state"];
  if (paid) state = "paid";
  else if (order.pay_at_bar) state = "pay_at_bar";
  else if (order.status === "cancelled") state = "cancelled";
  else state = "awaiting_payment";

  const shown = paid ?? paystack;
  return {
    orderId: order.id,
    orderNumber: order.order_number,
    seat: order.seat ?? "bar",
    state,
    lines,
    subtotalKobo: lines.reduce((s, l) => s + l.unitPriceKobo * l.quantity, 0),
    serviceChargeKobo: paid ? paid.service_charge_kobo : order.pay_at_bar ? 0 : (paystack?.service_charge_kobo ?? 0),
    method: paid?.method ?? null,
    reference: shown?.reference ?? null,
    paidAt: paid?.paid_at ?? null,
    createdAt: order.created_at,
  };
}

/** Table numbers for the seat picker. */
export async function getTableNumbers(): Promise<number[]> {
  const { data, error } = await db().from("tables").select("number").order("number");
  if (error) throw new Error(error.message);
  return (data ?? []).map((t) => t.number as number);
}
