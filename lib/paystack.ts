import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import type { Database } from "@/lib/paystack-types";

// Paystack for kiosk payments: a hosted checkout link (shown as a QR) plus a Pay with Transfer one-time account,
// both for the same order. Card details are only ever typed on Paystack's checkout, never in our app.
// The transfer charge carries the order reference with a "-T" suffix; both map back to the one payment row.

const API = "https://api.paystack.co";
export const TRANSFER_SUFFIX = "-T";

export function baseReference(reference: string): string {
  return reference.endsWith(TRANSFER_SUFFIX) ? reference.slice(0, -TRANSFER_SUFFIX.length) : reference;
}

async function call<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const key = env.paystackSecretKey;
  if (!key) throw Object.assign(new Error("Paystack is not configured"), { code: "payment_unavailable" });
  const res = await fetch(`${API}${path}`, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { status?: boolean; message?: string; data?: T };
  if (!res.ok || !json.status) {
    throw Object.assign(new Error(`Paystack ${path}: ${json.message ?? res.status}`), { code: "payment_unavailable" });
  }
  return json.data as T;
}

/** Paystack needs an email; guests give none, so each order gets a placeholder that identifies nothing personal. */
function placeholderEmail(reference: string) {
  return `${reference.toLowerCase()}@guests.celebr8lyfe.click`;
}

export async function initializeCheckout(input: { reference: string; amountKobo: number; callbackUrl: string; orderNumber: number }) {
  const data = await call<Database.InitializeResult>("/transaction/initialize", {
    method: "POST",
    body: {
      email: placeholderEmail(input.reference),
      amount: input.amountKobo,
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: ["card", "bank_transfer", "ussd"],
      metadata: { order_number: input.orderNumber, source: "kiosk" },
    },
  });
  return { checkoutUrl: data.authorization_url };
}

export async function createTransferAccount(input: { reference: string; amountKobo: number; expiresAt: Date }) {
  const data = await call<Database.TransferChargeResult>("/charge", {
    method: "POST",
    body: {
      email: placeholderEmail(input.reference),
      amount: input.amountKobo,
      reference: input.reference + TRANSFER_SUFFIX,
      bank_transfer: { account_expires_at: input.expiresAt.toISOString() },
    },
  });
  return {
    bank: data.bank?.name ?? "Paystack",
    account: data.account_number,
    accountName: data.account_name,
    expiresAt: data.account_expires_at ?? input.expiresAt.toISOString(),
  };
}

/** Recovery for a missed webhook: ask Paystack directly. */
export async function verifyTransaction(reference: string) {
  const data = await call<Database.VerifyResult>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return { status: data.status, amountKobo: data.amount, channel: data.channel, id: data.id };
}

/** x-paystack-signature is an HMAC-SHA512 of the raw body, keyed with the secret key. */
export function isValidSignature(rawBody: string, signature: string | null): boolean {
  const key = env.paystackSecretKey;
  if (!key || !signature) return false;
  const expected = createHmac("sha512", key).update(rawBody).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function methodFromChannel(channel: string | undefined): "card" | "transfer" | "ussd" | null {
  if (!channel) return null;
  if (channel === "card") return "card";
  if (channel === "ussd") return "ussd";
  if (["bank_transfer", "dedicated_nuban", "bank"].includes(channel)) return "transfer";
  return null;
}
