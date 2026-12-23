import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { env } from "@/lib/env";
import type { StaffRole } from "@/lib/types";

// Signed, HttpOnly cookies identify who is acting. The server checks them in every action before using the
// secret-key database client. Guests never get a password: their phone number is their identity.

const GUEST_COOKIE = "c8_guest";
const DEVICE_COOKIE = "c8_device";

function sign(payload: object): string {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const mac = createHmac("sha256", env.sessionSecret).update(body).digest("base64url");
  return `${body}.${mac}`;
}

function verify<T extends { exp: number }>(token: string | undefined): T | null {
  if (!token) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const expected = createHmac("sha256", env.sessionSecret).update(body).digest();
  const given = Buffer.from(mac, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as T;
    return payload.exp > Date.now() ? payload : null;
  } catch {
    return null;
  }
}

const cookieBase = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

// ── Staff ──────────────────────────────────────────────────────────────────
export type StaffSession = { staffId: string; name: string; role: StaffRole; exp: number };

/** Each staff screen keeps its own sign-in, so a waiter signing in on one browser never signs out the bar screen. */
export type StaffScreen = "waiter" | "bar" | "kitchen" | "reservations";
const staffCookie = (screen: StaffScreen) => `c8_staff_${screen}`;

const HOURS = 60 * 60 * 1000;
/** Waiter tablets are shared, so their sessions are a shift long. Station screens stay signed in. */
const STAFF_TTL: Record<StaffRole, number> = { waiter: 12 * HOURS, manager: 12 * HOURS, reservation_manager: 12 * HOURS, bar: 30 * 24 * HOURS, kitchen: 30 * 24 * HOURS };

export async function setStaffSession(staff: { id: string; name: string; role: StaffRole }, screen: StaffScreen) {
  const ttl = STAFF_TTL[staff.role];
  const session: StaffSession = { staffId: staff.id, name: staff.name, role: staff.role, exp: Date.now() + ttl };
  (await cookies()).set(staffCookie(screen), sign(session), { ...cookieBase, maxAge: ttl / 1000 });
}

export async function getStaffSession(screen: StaffScreen): Promise<StaffSession | null> {
  await connection(); // the expiry check reads the clock, so this runs per request, never at prerender
  return verify<StaffSession>((await cookies()).get(staffCookie(screen))?.value);
}

export async function clearStaffSession(screen: StaffScreen) {
  (await cookies()).delete(staffCookie(screen));
}

export class AuthError extends Error {
  code = "not_signed_in";
}

/** Throws unless a staff member with one of the roles is signed in on that screen. */
export async function requireStaff(roles: StaffRole[], screen: StaffScreen): Promise<StaffSession> {
  const session = await getStaffSession(screen);
  if (!session || !roles.includes(session.role)) throw new AuthError("Please sign in again.");
  return session;
}

// ── Guests ─────────────────────────────────────────────────────────────────
export type GuestSession = { guestId: string; exp: number };

export async function setGuestSession(guestId: string) {
  const ttl = 16 * HOURS;
  (await cookies()).set(GUEST_COOKIE, sign({ guestId, exp: Date.now() + ttl }), { ...cookieBase, maxAge: ttl / 1000 });
}

export async function getGuestSession(): Promise<GuestSession | null> {
  await connection();
  return verify<GuestSession>((await cookies()).get(GUEST_COOKIE)?.value);
}

/** Anonymous id kept in the guest's browser, for counting unique QR scanners. */
export async function getOrCreateDeviceId(): Promise<string> {
  const store = await cookies();
  const existing = store.get(DEVICE_COOKIE)?.value;
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const id = randomBytes(16).toString("hex");
  store.set(DEVICE_COOKIE, id, { ...cookieBase, maxAge: 365 * 24 * 60 * 60 });
  return id;
}
