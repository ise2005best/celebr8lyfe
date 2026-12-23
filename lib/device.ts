import "server-only";
import { cookies } from "next/headers";
import { isLoungeDevice, LOUNGE_COOKIE } from "@/lib/device-token";

/** Throws unless this request comes from a lounge device (set up at /setup). For kiosk and staff actions. */
export async function requireLoungeDevice() {
  if (!isLoungeDevice((await cookies()).get(LOUNGE_COOKIE)?.value)) {
    throw Object.assign(new Error("device_not_set_up"), { code: "device_not_set_up" });
  }
}
