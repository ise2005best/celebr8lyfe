// Nigerian mobile numbers. Guests type them the local way (0803 123 4567); we store E.164 (+2348031234567).

/** Returns +234XXXXXXXXXX, or null if it isn't a valid Nigerian mobile number. */
export function toE164(input: string): string | null {
  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("+234")) digits = digits.slice(4);
  else if (digits.startsWith("234") && digits.length === 13) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  if (!/^[789][01]\d{8}$/.test(digits)) return null;
  return `+234${digits}`;
}

/** Local digits as typed on a keypad → "0803 123 4567". */
export function formatLocal(digits: string): string {
  const d = digits.replace(/\D/g, "").slice(0, 11);
  return [d.slice(0, 4), d.slice(4, 7), d.slice(7, 11)].filter(Boolean).join(" ");
}

/** "+2348031234567" → "0803 ••• 4567" for screens that show a number back. */
export function maskE164(e164: string): string {
  const local = "0" + e164.replace(/^\+234/, "");
  return `${local.slice(0, 4)} ••• ${local.slice(-4)}`;
}

/** "+2348031234567" → "0803 123 4567", for staff screens that show a guest's number in full. */
export function localE164(e164: string): string {
  return formatLocal("0" + e164.replace(/^\+234/, ""));
}
