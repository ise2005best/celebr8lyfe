import { createHmac, timingSafeEqual } from "node:crypto";

// A lounge device (kiosk, waiter iPad, bar and kitchen screens) carries a signed cookie, set once at /setup with the
// setup code. proxy.ts lets only those devices open the kiosk and staff screens, so a guest's phone that opens
// /kiosk or /waiter by hand sees a neutral page instead. Kept free of "server-only" so proxy.ts can use it.

export const LOUNGE_COOKIE = "c8_lounge";
export const LOUNGE_TTL_DAYS = 400; // the longest a browser keeps a cookie

function secret(): string {
  const s = process.env.SESSION_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!s) throw new Error("SESSION_SECRET (or SUPABASE_SECRET_KEY) is needed to sign lounge devices");
  return s;
}

const mac = (body: string) => createHmac("sha256", secret()).update(`lounge:${body}`).digest("base64url");

export function signLoungeDevice(label: string): string {
  const body = Buffer.from(JSON.stringify({ label, exp: Date.now() + LOUNGE_TTL_DAYS * 86_400_000 })).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function isLoungeDevice(token: string | undefined): boolean {
  if (!token) return false;
  const [body, given] = token.split(".");
  if (!body || !given) return false;
  const a = Buffer.from(given, "base64url");
  const b = Buffer.from(mac(body), "base64url");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    return (JSON.parse(Buffer.from(body, "base64url").toString()) as { exp: number }).exp > Date.now();
  } catch {
    return false;
  }
}

/** Compares the code typed at /setup with DEVICE_SETUP_CODE. With no code configured, nothing can be set up. */
export function setupCodeMatches(typed: string): boolean {
  const code = process.env.DEVICE_SETUP_CODE;
  if (!code) return false;
  const a = Buffer.from(typed.trim().toLowerCase());
  const b = Buffer.from(code.trim().toLowerCase());
  return a.length === b.length && timingSafeEqual(a, b);
}
