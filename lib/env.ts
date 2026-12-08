import "server-only";

function required(name: string, ...fallbacks: string[]): string {
  for (const key of [name, ...fallbacks]) {
    const value = process.env[key];
    if (value) return value;
  }
  throw new Error(`Missing environment variable ${name}. Add it to .env.local (see .env.example).`);
}

/** Server-side configuration. Secrets here never reach the browser. */
export const env = {
  get supabaseUrl() {
    return required("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  },
  get supabaseSecretKey() {
    return required("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  },
  /** Signs staff and guest session cookies. Falls back to the Supabase secret so local setup needs one less value. */
  get sessionSecret() {
    return process.env.SESSION_SECRET || required("SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY");
  },
  /** Paystack is optional in M1: without a key the kiosk uses the payment simulator. */
  get paystackSecretKey(): string | null {
    return process.env.PAYSTACK_SECRET_KEY || null;
  },
  /** Public base URL, used for the Paystack callback link. */
  get appUrl() {
    return (process.env.APP_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || "http://localhost:3000").replace(/\/$/, "");
  },
  /** The simulator is for development and the stakeholder demo only. */
  get paymentSimulatorEnabled() {
    return !process.env.PAYSTACK_SECRET_KEY || process.env.PAYMENT_SIMULATOR === "on";
  },
};
