"use server";

import { z } from "zod";
import { requireLoungeDevice } from "@/lib/device";
import { attempt } from "@/lib/errors";
import { clearStaffSession, setStaffSession, type StaffScreen } from "@/lib/session";
import { db, rpc } from "@/lib/supabase/server";
import type { StaffRole } from "@/lib/types";

function fail(code: string): never {
  throw Object.assign(new Error(code), { code });
}

/** Which roles may sign in on each staff screen. The manager can use any of them. */
const SCREEN_ROLES: Record<StaffScreen, StaffRole[]> = {
  waiter: ["waiter", "manager"],
  reservations: ["reservation_manager", "manager"],
  bar: ["bar", "manager"],
  kitchen: ["kitchen", "manager"],
};

const signInSchema = z.object({ staffId: z.uuid(), pin: z.string().regex(/^\d{4,8}$/), screen: z.enum(["waiter", "bar", "kitchen", "reservations"]) });

/** Staff PIN sign-in on a shared tablet or station screen. The PIN is checked by the database (bcrypt). */
export async function staffSignIn(input: z.input<typeof signInSchema>) {
  return attempt(async () => {
    const parsed = signInSchema.safeParse(input);
    if (!parsed.success) fail("wrong_pin");
    const { staffId, pin, screen } = parsed.data;
    // Staff sign in only on the lounge's own devices (proxy.ts checks the screens too).
    await requireLoungeDevice();
    const { data: staff, error } = await db().from("staff").select("id, name, role, active").eq("id", staffId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!staff?.active || !SCREEN_ROLES[screen].includes(staff.role)) fail("staff_not_allowed");
    if (!(await rpc<boolean>("verify_staff_pin", { p_staff_id: staffId, p_pin: pin }))) fail("wrong_pin");
    await setStaffSession({ id: staff.id, name: staff.name, role: staff.role }, screen);
    return null;
  });
}

export async function staffSignOut(screen: StaffScreen) {
  await clearStaffSession(z.enum(["waiter", "bar", "kitchen", "reservations"]).parse(screen));
}
