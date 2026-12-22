import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { db } from "@/lib/supabase/server";

// W-03 / W-04: waiter alerts as web push notifications, so they reach the iPad with the app closed or the screen
// locked. The tray and the chime are unchanged; this is one extra notification per alert, sent once.

const TITLES: Record<string, string> = {
  confirm_order: "Confirm first order",
  new_order: "New order",
  preparing: "Being prepared",
  ready: "Ready to serve",
  help: "Help needed",
  bill_request: "Bill requested",
  unpaid_kiosk: "Pay at the bar",
  void_request: "Void declined",
  reservation: "Booking",
};

let configured: boolean | null = null;
function ready(): boolean {
  if (configured !== null) return configured;
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  configured = Boolean(publicKey && privateKey);
  if (configured) setVapidDetails(process.env.VAPID_SUBJECT || "https://www.celebr8lyfe.click", publicKey!, privateKey!);
  return configured;
}

export type PushSubscriptionInput = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Stores (or moves to this staff member) the push subscription of the tablet they're signed in on. */
export async function savePushSubscription(staffId: string, sub: PushSubscriptionInput, userAgent: string | null) {
  const { error } = await db()
    .from("push_subscriptions")
    .upsert(
      { staff_id: staffId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, user_agent: userAgent?.slice(0, 300) ?? null, last_seen_at: new Date().toISOString() },
      { onConflict: "endpoint" },
    );
  if (error) throw new Error(error.message);
}

export async function removePushSubscription(endpoint: string) {
  await db().from("push_subscriptions").delete().eq("endpoint", endpoint);
}

type Claimed = { id: string; type: string; message: string; target_staff_id: string | null; tables: { number: number } | { number: number }[] | null };
type Sub = { id: string; staff_id: string; endpoint: string; p256dh: string; auth: string; staff: { role: string; active: boolean } | { role: string; active: boolean }[] | null };
const one = <T,>(v: T | T[] | null): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

/**
 * Sends a push for every alert raised in the last few minutes that hasn't been pushed yet. Claiming the alerts
 * (setting pushed_at) is one UPDATE, so two requests running at once never send the same alert twice.
 * An alert for a table's waiter goes to that waiter's tablets; one with no waiter goes to every waiter and manager.
 */
export async function sendPendingPushes(): Promise<number> {
  if (!ready()) return 0;
  const supabase = db();
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const { data, error } = await supabase
    .from("alerts")
    .update({ pushed_at: new Date().toISOString() })
    .is("pushed_at", null)
    .gte("created_at", since)
    .select("id, type, message, target_staff_id, tables(number)");
  if (error || !data?.length) return 0;
  const alerts = (data as unknown as Claimed[]).filter((a) => !(a.type === "void_request" && !a.target_staff_id));
  if (!alerts.length) return 0;

  const { data: subsData } = await supabase.from("push_subscriptions").select("id, staff_id, endpoint, p256dh, auth, staff(role, active)");
  const subs = ((subsData ?? []) as unknown as Sub[]).filter((s) => one(s.staff)?.active);
  let sent = 0;
  await Promise.all(
    alerts.flatMap((a) => {
      const to = a.target_staff_id ? subs.filter((s) => s.staff_id === a.target_staff_id) : subs.filter((s) => ["waiter", "manager"].includes(one(s.staff)?.role ?? ""));
      const table = one(a.tables)?.number;
      // A booking alert names what happened in its message ("New booking. Table 4 · 22:30 …"): that's the title.
      const booking = a.type === "reservation" ? /^(New booking|Booking changed|Booking cancelled)\.\s*/.exec(a.message) : null;
      const kind = booking?.[1] ?? TITLES[a.type] ?? "Alert";
      const title = table && a.type !== "unpaid_kiosk" ? `${kind} · Table ${table}` : kind;
      const body = booking ? a.message.slice(booking[0].length) : a.message;
      const payload = JSON.stringify({ title, body, tag: a.id, url: "/waiter" });
      return to.map((s) =>
        sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 300, urgency: "high" })
          .then(() => void sent++)
          .catch(async (err: { statusCode?: number }) => {
            // The tablet unsubscribed or the browser dropped it: forget it.
            if (err.statusCode === 404 || err.statusCode === 410) await supabase.from("push_subscriptions").delete().eq("id", s.id);
          }),
      );
    }),
  );
  return sent;
}
