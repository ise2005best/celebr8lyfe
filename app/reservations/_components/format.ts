// Times and dates on the reservations screen, always in Lagos.

const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit", hour12: false });
const DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short" });
const LONG_DAY = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** "22:30" */
export const hhmm = (iso: string | number) => TIME.format(new Date(iso));
/** "Sat 31 Dec" */
export const dayLabel = (iso: string | number) => DAY.format(new Date(iso)).replace(",", "");
/** "Sat 31 Dec 2026" */
export const longDay = (iso: string | number) => LONG_DAY.format(new Date(iso)).replace(",", "");

/** A service day ("2026-12-31") at noon in Lagos, for labelling it. */
export const noonOf = (date: string) => `${date}T12:00:00+01:00`;

/** Moves a "YYYY-MM-DD" date by whole days. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The Lagos date and time of an instant, for the booking form's inputs. A night runs past midnight, so a 00:30
 * booking belongs to the previous service day but its date input shows the calendar date. */
export function lagosParts(iso: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour") === "24" ? "00" : get("hour")}:${get("minute")}` };
}

/** Lagos is UTC+1 all year. */
export const toInstant = (date: string, time: string) => `${date}T${time}:00+01:00`;

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("") || "?";

/** The service day a booking belongs to: the Lagos date, turning over at 06:00 (a 00:30 booking is the night before). */
export const serviceDayOf = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(new Date(iso).getTime() - 6 * 60 * 60 * 1000));
