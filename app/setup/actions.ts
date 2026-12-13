"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { LOUNGE_COOKIE, LOUNGE_TTL_DAYS, setupCodeMatches, signLoungeDevice } from "@/lib/device-token";

const schema = z.object({ code: z.string().min(1).max(100) });

/** Makes this browser a lounge device: it can then open the kiosk, waiter and station screens. */
export async function setUpDevice(input: z.input<typeof schema>): Promise<{ ok: boolean; message?: string }> {
  const parsed = schema.safeParse(input);
  if (!parsed.success || !setupCodeMatches(parsed.data.code)) {
    await new Promise((r) => setTimeout(r, 800)); // slows down guessing
    return { ok: false, message: "That code isn't right." };
  }
  (await cookies()).set(LOUNGE_COOKIE, signLoungeDevice("lounge"), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: LOUNGE_TTL_DAYS * 86_400,
  });
  return { ok: true };
}

/** Takes this browser off the lounge's device list (for a tablet that is being retired or lent out). */
export async function forgetDevice() {
  (await cookies()).delete(LOUNGE_COOKIE);
}
