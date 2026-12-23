import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { env } from "@/lib/env";

let client: SupabaseClient | null = null;

/**
 * Server-only Supabase client with the secret key. It bypasses RLS, so every caller must first check
 * who is acting (see lib/session.ts) and validate input. Never import this from a client component.
 */
export function db(): SupabaseClient {
  if (!client) {
    client = createClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
    });
  }
  return client;
}

/** Turns a Postgres function error into a short code, e.g. "blocked_combination". */
export function errorCode(error: { message?: string } | null | undefined): string {
  const message = error?.message ?? "unknown_error";
  return message.split(":")[0].trim();
}

/** Calls a Postgres function and throws a coded error on failure. */
export async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const err = new Error(error.message);
    (err as Error & { code?: string }).code = errorCode(error);
    throw err;
  }
  pushNewAlerts();
  return data as T;
}

/**
 * Any database function may raise waiter alerts, so after each call (once the response has gone) the server pushes
 * any alert not pushed yet. Cheap when there are none: one UPDATE that matches nothing.
 */
function pushNewAlerts() {
  try {
    after(async () => {
      const { sendPendingPushes } = await import("@/lib/push");
      await sendPendingPushes().catch(() => {});
    });
  } catch {
    // Outside a request (scripts, build): nothing to push.
  }
}
