import { mkdirSync, writeFileSync } from "node:fs";
import { LOUNGE_COOKIE, signLoungeDevice } from "../lib/device-token";

// Every test browser is a lounge device (as if set up at /setup), so it can open the kiosk and staff screens.
// Tests that play a guest's own phone start without this cookie.
export const LOUNGE_STATE = "e2e/.auth/lounge.json";

export default function globalSetup() {
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // CI provides the variables directly.
  }
  const host = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3001").hostname;
  mkdirSync("e2e/.auth", { recursive: true });
  const cookie = { name: LOUNGE_COOKIE, value: signLoungeDevice("e2e"), domain: host, path: "/", expires: Math.floor(Date.now() / 1000) + 86_400, httpOnly: true, secure: false, sameSite: "Lax" as const };
  writeFileSync(LOUNGE_STATE, JSON.stringify({ cookies: [cookie], origins: [] }));
}
