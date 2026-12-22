import "server-only";
import { randomBytes } from "node:crypto";
import { env } from "@/lib/env";
import { kioskServiceCharge } from "@/lib/money";
import { createTransferAccount, initializeCheckout, verifyTransaction, baseReference, methodFromChannel } from "@/lib/paystack";
import { db, rpc } from "@/lib/supabase/server";

export type KioskPayment = {
  reference: string;
  checkoutUrl: string;
  subtotalKobo: number;
  serviceChargeKobo: number;
  totalKobo: number;
  transfer: { bank: string; account: string; accountName: string; expiresAt: string } | null;
  simulated: boolean;
};

const TRANSFER_TTL_MS = 30 * 60 * 1000;

/**
 * Creates the one Paystack payment for a kiosk order: a checkout link for the QR and a one-time transfer account.
 * Without Paystack keys (M1 demo) the simulator stands in: the QR opens our own test payment page.
 * If only the transfer account fails, the QR still works; if checkout fails, the caller offers pay at the bar.
 */
export async function startKioskPayment(order: { orderId: string; orderNumber: number; subtotalKobo: number }): Promise<KioskPayment> {
  const serviceChargeKobo = kioskServiceCharge(order.subtotalKobo);
  const totalKobo = order.subtotalKobo + serviceChargeKobo;
  const reference = `C8-${order.orderNumber}-${randomBytes(4).toString("hex").toUpperCase()}`;
  const expiresAt = new Date(Date.now() + TRANSFER_TTL_MS);
  const simulated = env.paymentSimulatorEnabled && !env.paystackSecretKey;

  let checkoutUrl: string;
  let transfer: KioskPayment["transfer"] = null;
  if (simulated) {
    checkoutUrl = `${env.appUrl}/pay/${reference}`;
    transfer = {
      bank: "Test Bank (simulated)",
      account: `99${String(order.orderNumber).padStart(3, "0")}${randomBytes(3).readUIntBE(0, 3).toString().padStart(5, "0").slice(0, 5)}`,
      accountName: "CELEBR8LYFE / PAYSTACK (TEST)",
      expiresAt: expiresAt.toISOString(),
    };
  } else {
    ({ checkoutUrl } = await initializeCheckout({
      reference,
      amountKobo: totalKobo,
      callbackUrl: `${env.appUrl}/pay/${reference}`,
      orderNumber: order.orderNumber,
    }));
    transfer = await createTransferAccount({ reference, amountKobo: totalKobo, expiresAt }).catch((err) => {
      console.error("Transfer account unavailable", err);
      return null;
    });
  }

  await rpc("create_kiosk_payment", {
    p_order_id: order.orderId,
    p_service_charge_kobo: serviceChargeKobo,
    p_reference: reference,
    p_checkout_url: checkoutUrl,
    p_transfer_bank: transfer?.bank ?? null,
    p_transfer_account: transfer?.account ?? null,
    p_transfer_account_name: transfer?.accountName ?? null,
    p_expires_at: transfer?.expiresAt ?? null,
  });

  return { reference, checkoutUrl, subtotalKobo: order.subtotalKobo, serviceChargeKobo, totalKobo, transfer, simulated };
}

/** Applies a confirmation from any source. Safe to call repeatedly: each event key is processed at most once. */
export async function applyPaystackConfirmation(input: {
  reference: string;
  eventKey: string;
  eventType: string;
  amountKobo: number;
  channel?: string;
  payload?: unknown;
}) {
  return rpc<string>("confirm_paystack_payment", {
    p_reference: baseReference(input.reference),
    p_event_key: input.eventKey,
    p_event_type: input.eventType,
    p_payload: input.payload ?? {},
    p_amount_paid_kobo: input.amountKobo,
    p_method: methodFromChannel(input.channel),
  });
}

/** Recovers a missed webhook by asking Paystack about the checkout and transfer references. */
export async function recoverByReference(reference: string): Promise<string | null> {
  if (!env.paystackSecretKey) return null;
  for (const ref of [reference, `${reference}-T`]) {
    const result = await verifyTransaction(ref).catch(() => null);
    if (result?.status === "success") {
      return applyPaystackConfirmation({
        reference: ref,
        eventKey: `charge.success:${result.id}`,
        eventType: "verify",
        amountKobo: result.amountKobo,
        channel: result.channel,
        payload: result,
      });
    }
  }
  return null;
}

/** The simulator's "payment received" (M1 demo only). */
/** Demo only. `short`: a transfer ₦500 short of the total, which isn't applied (the kiosk's wrong-amount screen). */
export async function simulatePaid(reference: string, method: "card" | "transfer" | "ussd", opts: { short?: boolean } = {}) {
  if (!env.paymentSimulatorEnabled) throw Object.assign(new Error("Simulator off"), { code: "staff_not_allowed" });
  const { data } = await db().from("payments").select("amount_kobo, service_charge_kobo").eq("reference", reference).eq("channel", "paystack").maybeSingle();
  if (!data) throw Object.assign(new Error("Unknown reference"), { code: "order_not_awaiting_payment" });
  return applyPaystackConfirmation({
    reference,
    eventKey: opts.short ? `simulated-short:${reference}:${Date.now()}` : `simulated:${reference}`,
    eventType: "simulated",
    amountKobo: data.amount_kobo + data.service_charge_kobo - (opts.short ? 50_000 : 0),
    channel: method === "transfer" ? "bank_transfer" : method,
  });
}
