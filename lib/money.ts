// Money is integer kobo everywhere. Format naira only at the edge.

const nairaFormat = new Intl.NumberFormat("en-NG", { maximumFractionDigits: 0 });

/** 1_250_000 kobo → "₦12,500". Kobo shows only when present. */
export function formatNaira(kobo: number): string {
  const sign = kobo < 0 ? "−" : "";
  const abs = Math.abs(Math.round(kobo));
  const naira = Math.floor(abs / 100);
  const rest = abs % 100;
  return `${sign}₦${nairaFormat.format(naira)}${rest ? "." + String(rest).padStart(2, "0") : ""}`;
}

// Paystack Nigeria local transactions: 1.5% + ₦100, the ₦100 waived under ₦2,500, the fee capped at ₦2,000.
const PERCENT_BPS = 150; // 1.5% in basis points
const FLAT_KOBO = 10_000;
const FLAT_WAIVED_BELOW_KOBO = 250_000;
const FEE_CAP_KOBO = 200_000;

/** The fee Paystack deducts from a transaction of `totalKobo` (rounded up to be safe). */
export function paystackFee(totalKobo: number): number {
  const percent = Math.ceil((totalKobo * PERCENT_BPS) / 10_000);
  const flat = totalKobo >= FLAT_WAIVED_BELOW_KOBO ? FLAT_KOBO : 0;
  return Math.min(percent + flat, FEE_CAP_KOBO);
}

/**
 * Service charge for a kiosk payment: the smallest whole-naira amount that, added to the order, leaves the lounge
 * the full order amount after Paystack's fee. Pay-at-the-bar and table payments have no service charge.
 */
export function kioskServiceCharge(orderKobo: number): number {
  if (!Number.isInteger(orderKobo) || orderKobo <= 0) throw new Error("Order amount must be a positive whole number of kobo");
  const covers = (charge: number) => orderKobo + charge - paystackFee(orderKobo + charge) >= orderKobo;
  // Closed-form estimate, rounded up to whole naira, then corrected in ₦1 steps (the ₦100 flat fee
  // starts at ₦2,500, so a step can cross the threshold).
  const flat = orderKobo + FLAT_KOBO >= FLAT_WAIVED_BELOW_KOBO ? FLAT_KOBO : 0;
  const estimate = Math.min(Math.ceil(((orderKobo + flat) * 10_000) / (10_000 - PERCENT_BPS)) - orderKobo, FEE_CAP_KOBO);
  let charge = Math.ceil(Math.max(estimate, 0) / 100) * 100;
  while (!covers(charge)) charge += 100;
  while (charge >= 100 && covers(charge - 100)) charge -= 100;
  return charge;
}

/** Equal split in kobo: each payer pays the floor share; Bill 1 (the guest who asked to split) also takes the remainder. */
export function splitEqually(balanceKobo: number, payers: number): number[] {
  if (!Number.isInteger(payers) || payers < 1) throw new Error("Payers must be at least 1");
  const share = Math.floor(balanceKobo / payers);
  // The leftover kobo goes to Bill 1: the guest who asked to split pays it (agreed 20 Dec).
  return Array.from({ length: payers }, (_, i) => (i === 0 ? balanceKobo - share * (payers - 1) : share));
}

/**
 * A split bill as it stands now: what's left, shared equally among the payers who haven't paid yet. The guest's bill
 * and the waiter tablet both use this, so they always show the same amounts. Null when the bill isn't split.
 * paidSinceSplit counts only payments made after the split was chosen (tabs.split_payments_before marks where it
 * started): anything paid earlier is already off the balance, so it mustn't also take away a payer.
 */
export function remainingShares(balanceKobo: number, splitCount: number | null, paidSinceSplit: number): number[] | null {
  if (!splitCount || splitCount < 2 || balanceKobo <= 0) return null;
  return splitEqually(balanceKobo, Math.max(1, splitCount - paidSinceSplit));
}

/**
 * How staff read an equal split, instead of a list of amounts: "₦11,500 from each of 3 payers". The first share,
 * which carries any leftover kobo, is named apart: "₦11,500.02 from Bill 1, ₦11,500 from each of the other 2".
 * firstBill numbers that share when earlier bills are already paid. The bill-request alert (guest_request_bill,
 * migration 20261222000200) words it the same way.
 */
export function describeSplit(shares: number[], firstBill = 1): string {
  const [first, ...rest] = shares;
  if (first === undefined) return "";
  if (rest.length === 0) return `${formatNaira(first)} from the last payer`;
  if (rest.every((a) => a === first)) return `${formatNaira(first)} from each of ${shares.length} ${firstBill > 1 ? "still to pay" : "payers"}`;
  return `${formatNaira(first)} from Bill ${firstBill}, ${formatNaira(rest[0])} from ${rest.length === 1 ? "the other" : `each of the other ${rest.length}`}`;
}

/** Table bill rates (basis points of the subtotal). Each tab stores its own copy when it opens; these are the defaults. */
export const TABLE_SERVICE_FEE_BPS = 1000; // 10%
export const TABLE_CONSUMPTION_TAX_BPS = 500; // 5% Lagos consumption tax

/** A percentage of a kobo amount, rounded half up to the kobo. Matches public.percent_of in the database. */
export function percentOf(kobo: number, bps: number): number {
  return Math.floor((kobo * bps + 5000) / 10000);
}

export type TableCharges = { subtotalKobo: number; serviceFeeKobo: number; consumptionTaxKobo: number; totalKobo: number };

/** Table bills: subtotal, 10% service fee and 5% consumption tax, both on the subtotal. Kiosk orders don't use this. */
export function tableCharges(subtotalKobo: number, serviceFeeBps = TABLE_SERVICE_FEE_BPS, consumptionTaxBps = TABLE_CONSUMPTION_TAX_BPS): TableCharges {
  const serviceFeeKobo = percentOf(subtotalKobo, serviceFeeBps);
  const consumptionTaxKobo = percentOf(subtotalKobo, consumptionTaxBps);
  return { subtotalKobo, serviceFeeKobo, consumptionTaxKobo, totalKobo: subtotalKobo + serviceFeeKobo + consumptionTaxKobo };
}
