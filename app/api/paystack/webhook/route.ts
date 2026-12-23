import { applyPaystackConfirmation } from "@/lib/payments";
import { isValidSignature } from "@/lib/paystack";

/**
 * Paystack webhook. Verifies x-paystack-signature (HMAC-SHA512 of the raw body), then records the event.
 * Each event is processed at most once (payment_events.provider_event_key is unique), so retries are safe.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!isValidSignature(raw, request.headers.get("x-paystack-signature"))) {
    return new Response("Invalid signature", { status: 401 });
  }

  let event: { event?: string; data?: { id?: number; reference?: string; amount?: number; channel?: string } };
  try {
    event = JSON.parse(raw);
  } catch {
    return new Response("Bad payload", { status: 400 });
  }

  if (event.event === "charge.success" && event.data?.reference && typeof event.data.amount === "number") {
    try {
      const result = await applyPaystackConfirmation({
        reference: event.data.reference,
        eventKey: `charge.success:${event.data.id ?? event.data.reference}`,
        eventType: "charge.success",
        amountKobo: event.data.amount,
        channel: event.data.channel,
        payload: event,
      });
      if (result !== "paid" && result !== "duplicate" && result !== "already_paid") {
        console.warn("Paystack webhook not applied", event.data.reference, result);
      }
    } catch (err) {
      console.error("Paystack webhook failed", err);
      // Ask Paystack to retry later.
      return new Response("Retry", { status: 500 });
    }
  }
  return new Response("ok", { status: 200 });
}
