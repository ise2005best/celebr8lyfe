"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { QR } from "@/components/ui/qr";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { useLive } from "@/lib/realtime/use-live";
import { formatNaira } from "@/lib/money";
import { cancelKioskOrder, getKioskOrderStatus, payAtBarInstead, simulateKioskPayment, type PlacedKioskOrder } from "../actions";

const HOLD_MS = 5 * 60 * 1000;
const STILL_PAYING_GRACE_S = 60;

type Props = {
  order: PlacedKioskOrder;
  simulator: boolean;
  onDone: (view: KioskOrderView) => void;
  onCancelled: () => void;
};

/**
 * K-05 / K-07 / K-08: two ways to pay side by side, the service charge shown before payment, and pay at the bar always
 * available. The screen switches by itself within 2 s of Paystack's confirmation (Realtime ping, plus a fallback check).
 */
export function PaymentScreen({ order, simulator, onDone, onCancelled }: Props) {
  const payment = order.payment;
  const [stillPaying, setStillPaying] = useState<number | null>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);
  const checks = useRef(0);

  const finish = useCallback(
    (view: KioskOrderView) => {
      if (finished.current) return;
      finished.current = true;
      onDone(view);
    },
    [onDone],
  );

  const refresh = useCallback(async () => {
    checks.current += 1;
    // Every few checks, also ask Paystack directly in case a webhook was missed.
    const res = await getKioskOrderStatus(order.orderId, { verify: checks.current % 4 === 0 });
    if (res.ok && res.data && (res.data.state === "paid" || res.data.state === "pay_at_bar")) finish(res.data);
  }, [order.orderId, finish]);

  const { online } = useLive([`order:${order.orderId}`], { onChange: refresh, pollMs: 5_000, enabled: Boolean(payment) });

  // Hold for 5 minutes, then ask "Still paying?" before cancelling. A guest mid-transfer is never sent home silently.
  useEffect(() => {
    if (!payment) return;
    const timer = setTimeout(() => setStillPaying(STILL_PAYING_GRACE_S), HOLD_MS);
    return () => clearTimeout(timer);
  }, [payment, stillPaying === null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stillPaying === null) return;
    if (stillPaying <= 0) {
      cancelKioskOrder(order.orderId).finally(onCancelled);
      return;
    }
    const t = setTimeout(() => setStillPaying((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [stillPaying, order.orderId, onCancelled]);

  const payAtBar = () =>
    start(async () => {
      setError(null);
      const res = await payAtBarInstead(order.orderId);
      if (res.ok && res.data) finish(res.data);
      else if (!res.ok) setError(res.message);
    });

  const cancel = () =>
    start(async () => {
      await cancelKioskOrder(order.orderId);
      onCancelled();
    });

  // Paystack (or the internet) is unavailable: offer pay at the bar straight away.
  if (!payment) {
    return (
      <div className="flex min-h-full flex-col justify-center gap-8 p-12">
        <h1 className="text-[2.75rem] font-semibold leading-tight tracking-tight">Card and transfer payments aren&apos;t available right now</h1>
        <p className="text-xl text-muted">Your order #{order.orderNumber} is ready to go. Send it to the bar and pay there when you collect. No service charge.</p>
        {error && <p className="text-lg text-bad">{error}</p>}
        <Button size="xl" block onClick={payAtBar} disabled={busy}>
          Send to the bar, pay there
        </Button>
        <Button variant="ghost" size="lg" onClick={cancel} disabled={busy}>
          Cancel order
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-full flex-col gap-7 px-10 py-9">
      <div className="flex items-start justify-between gap-6">
        <div>
          <div className="text-lg text-muted">Order #{order.orderNumber}</div>
          <h1 className="text-[2.75rem] font-semibold leading-tight tracking-tight">Pay to send your order</h1>
        </div>
        <div className="text-right">
          <div className="text-lg text-muted">Total</div>
          <div className="tnum text-[2.75rem] font-semibold leading-tight tracking-tight">{formatNaira(payment.totalKobo)}</div>
        </div>
      </div>

      <div className="flex flex-col gap-2 rounded-md border border-line bg-surface px-6 py-4 text-lg">
        <Row label="Order" value={formatNaira(payment.subtotalKobo)} />
        <Row label="Service charge (covers the card and transfer fee)" value={formatNaira(payment.serviceChargeKobo)} muted />
      </div>

      <div className="grid grid-cols-[1.15fr_1fr] gap-5">
        <section className="flex flex-col items-center gap-5 rounded-xl bg-fg p-7 text-bg">
          <div className="self-start">
            <h2 className="text-2xl font-semibold tracking-tight">Pay on your phone</h2>
          </div>
          <QR value={payment.checkoutUrl} className="aspect-square w-full max-w-[15rem] [&>svg]:h-full [&>svg]:w-full" label="Scan to pay" />
          <ol className="w-full space-y-1.5 text-lg">
            <li><span className="font-semibold">1.</span> Open your phone camera</li>
            <li><span className="font-semibold">2.</span> Scan the code</li>
            <li><span className="font-semibold">3.</span> Pay by card, transfer or USSD</li>
          </ol>
        </section>

        <section className="flex flex-col gap-4 rounded-xl bg-surface p-7">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">Or transfer</h2>
          </div>
          {payment.transfer ? (
            <>
              <Field label="Bank" value={payment.transfer.bank} />
              <Field label="Account number" value={payment.transfer.account} big />
              <Field label="Account name" value={payment.transfer.accountName} />
              <Field label="Exact amount" value={formatNaira(payment.totalKobo)} />
              <Countdown until={payment.transfer.expiresAt} />
              <p className="text-sm text-subtle">For this order only. Send the exact amount: a different amount won&apos;t go through.</p>
            </>
          ) : (
            <p className="text-lg text-muted">Bank transfer isn&apos;t available right now. Scan the code to pay by transfer on your phone instead.</p>
          )}
        </section>
      </div>

      <div className="flex items-center justify-center gap-3 py-2 text-xl text-muted" role="status">
        <span className="relative flex h-3 w-3">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-ok opacity-60" />
          <span className="relative inline-flex h-3 w-3 rounded-full bg-ok" />
        </span>
        {online ? "Waiting for your payment. This screen updates by itself." : "Reconnecting… your payment will still go through."}
      </div>

      {error && <p className="text-center text-lg text-bad">{error}</p>}

      {simulator && <Simulator reference={payment.reference} onPaid={refresh} />}

      <div className="mt-auto grid grid-cols-2 gap-4">
        <Button variant="secondary" size="xl" onClick={payAtBar} disabled={busy}>
          Pay at the bar instead
        </Button>
        <Button variant="ghost" size="xl" onClick={cancel} disabled={busy}>
          Cancel order
        </Button>
      </div>

      {stillPaying !== null && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/80 p-10">
          <div className="w-full max-w-[32rem] animate-rise rounded-lg border border-line bg-surface p-10 text-center">
            <div className="text-3xl font-semibold tracking-tight">Still paying?</div>
            <p className="mt-3 text-lg text-muted">
              We&apos;ll cancel this order in <span className="tnum font-semibold text-fg">{stillPaying}s</span>. If you&apos;ve already paid, it will
              still reach the bar.
            </p>
            <div className="mt-8 flex flex-col gap-3">
              <Button size="xl" block onClick={() => setStillPaying(null)}>
                Yes, I&apos;m still paying
              </Button>
              <Button variant="ghost" size="lg" block onClick={cancel}>
                No, cancel my order
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-center justify-between gap-6 ${muted ? "text-muted" : ""}`}>
      <span>{label}</span>
      <span className="tnum font-semibold">{value}</span>
    </div>
  );
}

function Field({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div>
      <div className="text-sm text-muted">{label}</div>
      <div className={big ? "tnum font-mono text-[2rem] font-semibold tracking-wider" : "text-lg font-semibold"}>{value}</div>
    </div>
  );
}

function Countdown({ until }: { until: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, new Date(until).getTime() - now);
  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);
  return (
    <div className="text-base text-muted">
      {left > 0 ? (
        <>
          Account expires in <span className="tnum font-semibold text-fg">{mm}:{String(ss).padStart(2, "0")}</span>
        </>
      ) : (
        <span className="text-warn">This account has expired. Scan the code or pay at the bar.</span>
      )}
    </div>
  );
}

/** Demo only (no Paystack keys yet): stands in for Paystack's confirmation. */
function Simulator({ reference, onPaid }: { reference: string; onPaid: () => void }) {
  const [busy, start] = useTransition();
  const pay = (method: "card" | "transfer") =>
    start(async () => {
      await simulateKioskPayment(reference, method);
      onPaid();
    });
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-dashed border-line-strong px-5 py-3">
      <span className="text-sm text-subtle">Demo mode · no real payment</span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => pay("card")}>
          Simulate card payment
        </Button>
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => pay("transfer")}>
          Simulate transfer
        </Button>
      </div>
    </div>
  );
}
