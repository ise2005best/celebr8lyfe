"use server";

import { z } from "zod";
import { requireLoungeDevice } from "@/lib/device";
import { attempt } from "@/lib/errors";
import { getKioskOrder } from "@/lib/data/kiosk";
import { recoverByReference, simulatePaid, startKioskPayment, type KioskPayment } from "@/lib/payments";
import { toE164 } from "@/lib/phone";
import { rpc } from "@/lib/supabase/server";

const lineSchema = z
  .object({
    menuItemId: z.uuid().optional(),
    optionIds: z.array(z.uuid()).max(10).optional(),
    quantity: z.number().int().min(1).max(50),
    notes: z.string().max(200).optional(),
  })
  .refine((l) => Boolean(l.menuItemId) !== Boolean(l.optionIds?.length), "A line is a menu item or a custom drink");

const orderSchema = z.object({
  name: z.string().trim().min(1).max(40),
  /** The kiosk asks for the name only since 22 Dec; kept optional for the table-style payload. */
  phone: z.string().max(16).optional(),
  /** Every kiosk order is collected at the bar (22 Dec), and any waiter can serve it: nothing else is accepted. */
  seat: z.literal("bar"),
  payAtBar: z.boolean(),
  lines: z.array(lineSchema).min(1).max(40),
});

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

function invalid(): never {
  fail("invalid_input");
}

export type PlacedKioskOrder = {
  orderId: string;
  orderNumber: number;
  payment: KioskPayment | null;
  /** Paystack couldn't start: the screen offers pay at the bar straight away (K-08). */
  paymentUnavailable: boolean;
};

/** Places a kiosk order (K-04: the name only since 22 Dec). Paid first, then made: it reaches the stations only once paid (or pay at the bar). */
export async function placeKioskOrder(input: z.input<typeof orderSchema>) {
  return attempt<PlacedKioskOrder>(async () => {
    await requireLoungeDevice(); // kiosk actions run only on the lounge's kiosk
    const parsed = orderSchema.safeParse(input);
    if (!parsed.success) invalid();
    const { name, seat, payAtBar, lines } = parsed.data;
    const given = parsed.data.phone?.replace(/\D/g, "") ?? "";
    const phone = given ? toE164(given) : null;
    if (given && !phone) fail("invalid_phone");

    const guestId = await rpc<string>("upsert_guest", { p_phone: phone, p_name: name }).catch((err: Error) => {
      // Until migration 20261217000100 is applied, the database still needs a phone number.
      if (!phone && /null value in column "phone"/.test(err.message)) fail("phone_required");
      throw err;
    });
    const order = await rpc<{ order_id: string; order_number: number; total_kobo: number }>("place_order", {
      p: {
        channel: "kiosk",
        guest_id: guestId,
        seat,
        pay_at_bar: payAtBar,
        lines: lines.map((l) => ({ menu_item_id: l.menuItemId, option_ids: l.optionIds, quantity: l.quantity, notes: l.notes })),
      },
    });

    if (payAtBar) return { orderId: order.order_id, orderNumber: order.order_number, payment: null, paymentUnavailable: false };
    try {
      const payment = await startKioskPayment({ orderId: order.order_id, orderNumber: order.order_number, subtotalKobo: Number(order.total_kobo) });
      return { orderId: order.order_id, orderNumber: order.order_number, payment, paymentUnavailable: false };
    } catch (err) {
      console.error("Kiosk payment could not start", err);
      return { orderId: order.order_id, orderNumber: order.order_number, payment: null, paymentUnavailable: true };
    }
  });
}

/** Payment screen status. If a payment seems slow, it also checks Paystack directly (missed-webhook recovery). */
export async function getKioskOrderStatus(orderId: string, opts: { verify?: boolean } = {}) {
  return attempt(async () => {
    await requireLoungeDevice(); // kiosk actions run only on the lounge's kiosk
    if (!z.uuid().safeParse(orderId).success) invalid();
    let view = await getKioskOrder(orderId);
    if (view && opts.verify && view.state === "awaiting_payment" && view.reference) {
      const recovered = await recoverByReference(view.reference);
      if (recovered === "paid") view = await getKioskOrder(orderId);
    }
    return view;
  });
}

/** K-08: send the order to the bar marked Unpaid, with no service charge. */
export async function payAtBarInstead(orderId: string) {
  return attempt(async () => {
    await requireLoungeDevice(); // kiosk actions run only on the lounge's kiosk
    if (!z.uuid().safeParse(orderId).success) invalid();
    await rpc("kiosk_pay_at_bar", { p_order_id: orderId });
    return getKioskOrder(orderId);
  });
}

/** K-07: the guest left the payment screen. A payment that still lands later releases the order. */
export async function cancelKioskOrder(orderId: string) {
  return attempt(async () => {
    await requireLoungeDevice(); // kiosk actions run only on the lounge's kiosk
    if (!z.uuid().safeParse(orderId).success) invalid();
    await rpc("kiosk_cancel_order", { p_order_id: orderId });
    return null;
  });
}

/** Demo only: pretend Paystack confirmed the payment. Disabled once real Paystack keys are set. */
export async function simulateKioskPayment(reference: string, method: "card" | "transfer" | "ussd", opts: { short?: boolean } = {}) {
  return attempt(async () => {
    await requireLoungeDevice(); // kiosk actions run only on the lounge's kiosk
    if (!/^C8-\d+-[A-F0-9]{8}$/.test(reference)) invalid();
    return simulatePaid(reference, method, { short: opts.short === true });
  });
}
