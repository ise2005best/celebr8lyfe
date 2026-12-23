"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { IconClock } from "@/components/ui/icons";
import { QR } from "@/components/ui/qr";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { useLive } from "@/lib/realtime/use-live";
import { formatNaira } from "@/lib/money";
import type { KioskPayment } from "@/lib/payments";
import { cancelKioskOrder, getKioskOrderStatus, payAtBarInstead, simulateKioskPayment, type PlacedKioskOrder } from "../actions";
import { DialogTitle, KioskButton, KioskDialog, KioskPage } from "./chrome";

const HOLD_MS = 5 * 60 * 1000;
const STILL_PAYING_GRACE_S = 60;

type Props = {
  order: PlacedKioskOrder;
  simulator: boolean;
  /** viaPhone: the guest paid from the QR, so Paystack's receipt is on their phone too. */
  onDone: (view: KioskOrderView, viaPhone: boolean) => void;
  /** Back: the order is cancelled and the guest returns to checkout with the cart kept. */
  onBack: () => void;
  onCancelled: () => void;
};

/**
 * K-05 / K-07 / K-08 (v2, agreed 22 Dec): bank transfer is the main way to pay, with the exact amount and a one-time
 * account; paying on the phone (QR) is the alternative, and Pay at the bar asks first. A transfer of the wrong amount
 * isn't applied: the screen says so and shows the account again. The screen moves on by itself within 2 s of
 * Paystack's confirmation (Realtime ping, plus a fallback check).
 */
export function PaymentScreen({ order, simulator, onDone, onBack, onCancelled }: Props) {
  const payment = order.payment;
  const [mode, setMode] = useState<"transfer" | "phone">(payment?.transfer ? "transfer" : "phone");
  const [confirmBar, setConfirmBar] = useState(false);
  const [stillPaying, setStillPaying] = useState<number | null>(null);
  const [mismatch, setMismatch] = useState<KioskOrderView["mismatch"]>(null);
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const finished = useRef(false);
  const checks = useRef(0);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const finish = useCallback(
    (view: KioskOrderView) => {
      if (finished.current) return;
      finished.current = true;
      onDone(view, modeRef.current === "phone" && view.state === "paid");
    },
    [onDone],
  );

  const refresh = useCallback(async () => {
    checks.current += 1;
    // Every few checks, also ask Paystack directly in case a webhook was missed.
    const res = await getKioskOrderStatus(order.orderId, { verify: checks.current % 4 === 0 });
    if (!res.ok || !res.data) return;
    if (res.data.state === "paid" || res.data.state === "pay_at_bar") finish(res.data);
    else if (res.data.mismatch) setMismatch(res.data.mismatch);
  }, [order.orderId, finish]);

  const { online } = useLive([`order:${order.orderId}`], { onChange: refresh, pollMs: 5_000, livePollMs: 5_000, enabled: Boolean(payment) });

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
      else if (!res.ok) {
        setConfirmBar(false);
        setError(res.message);
      }
    });

  const cancel = () =>
    start(async () => {
      await cancelKioskOrder(order.orderId);
      onCancelled();
    });

  const back = () =>
    start(async () => {
      await cancelKioskOrder(order.orderId);
      onBack();
    });

  const barDialog = confirmBar && (
    <KioskDialog label="Pay at the bar?">
      <DialogTitle>Pay at the bar?</DialogTitle>
      <p className="text-[1.08rem] text-muted">Your order goes to the bar unpaid. Pay on the card machine when you collect. No service charge.</p>
      <div className="mt-[1.3rem] flex items-baseline justify-between gap-4">
        <span className="text-[1.08rem] text-muted">To pay at the bar</span>
        <span className="tnum text-[1.94rem] font-bold">{formatNaira(payment?.subtotalKobo ?? 0)}</span>
      </div>
      <div className="mt-[1.55rem] flex flex-col gap-[0.52rem]">
        <KioskButton block disabled={busy} onClick={payAtBar}>
          Send to the bar
        </KioskButton>
        <KioskButton block variant="utility" disabled={busy} onClick={() => setConfirmBar(false)}>
          Cancel
        </KioskButton>
      </div>
    </KioskDialog>
  );

  // Paystack (or the internet) is unavailable: offer pay at the bar straight away.
  if (!payment) {
    return (
      <KioskPage title="Pay at the bar">
        <div className="rounded-[1.03rem] border border-line bg-surface p-[1.8rem]">
          <h2 className="font-display text-[2.6rem] leading-[1.1]">Card and transfer payments aren&apos;t available right now</h2>
          <p className="mt-[0.69rem] text-[1.08rem] text-muted">Your order #{order.orderNumber} is ready to go. Send it to the bar and pay there when you collect. No service charge.</p>
        </div>
        {error && <p className="mt-[0.69rem] text-[1.03rem] text-bad">{error}</p>}
        <div className="mt-auto flex flex-col gap-[0.78rem] pt-[1.3rem]">
          <KioskButton block disabled={busy} onClick={payAtBar}>
            Send to the bar, pay there
          </KioskButton>
          <KioskButton block variant="utility" disabled={busy} onClick={cancel}>
            Cancel order
          </KioskButton>
        </div>
      </KioskPage>
    );
  }

  const transfer = payment.transfer;
  const shownMode = transfer ? mode : "phone";

  return (
    <KioskPage title={mismatch ? "That transfer didn't match" : "Pay for your order"} onBack={busy ? undefined : back}>
      {mismatch ? (
        <>
          <div className="mb-[1.42rem] rounded-[1.03rem] border border-line bg-surface p-[1.8rem]">
            <div className="tnum text-[1.42rem] font-bold text-warn">We received {formatNaira(mismatch.paidKobo)}</div>
            <div className="tnum mt-[0.26rem] text-[1.16rem]">You needed to send exactly {formatNaira(mismatch.expectedKobo)}</div>
            <p className="mt-[0.69rem] text-[1.03rem] text-muted">
              The transfer wasn&apos;t applied to your order, and nothing has gone to the bar. If money left your account, show this screen to our team at the bar.
            </p>
          </div>
          <h2 className="mb-[0.78rem] font-display text-[2.6rem] leading-[1.1]">Try again</h2>
        </>
      ) : (
        <div className="mb-[1.42rem] text-center">
          <div className="text-[1.08rem] text-muted">Total to pay</div>
          <div className="tnum my-[0.17rem] text-[4.65rem] font-bold leading-[1.05]">{formatNaira(payment.totalKobo)}</div>
          <div className="text-[1.03rem] text-muted">Includes {formatNaira(payment.serviceChargeKobo)} service charge (covers Paystack&apos;s fee)</div>
        </div>
      )}

      {shownMode === "transfer" && transfer ? (
        <TransferCard payment={payment} transfer={transfer} online={online} />
      ) : (
        <section className="flex flex-col items-center gap-[1.03rem] rounded-[1.03rem] border border-line bg-surface p-[1.8rem] text-center">
          <h2 className="text-[1.55rem] font-bold">Scan with your phone camera</h2>
          <p className="text-[1.08rem] text-muted">Card or transfer. The amount is filled in for you.</p>
          <div className="rounded-[0.86rem] bg-white p-[0.9rem]">
            <QR value={payment.checkoutUrl} className="aspect-square w-[13rem] text-black [&>svg]:h-full [&>svg]:w-full" label="Scan to pay" />
          </div>
          <Waiting online={online}>Waiting for your payment…</Waiting>
        </section>
      )}

      {error && <p className="mt-[0.69rem] text-center text-[1.03rem] text-bad">{error}</p>}
      {simulator && <Simulator reference={payment.reference} onPaid={refresh} />}

      <div className="mt-auto flex flex-col gap-[0.78rem] pt-[1.3rem]">
        {transfer && (
          <KioskButton block variant="tint" onClick={() => setMode(shownMode === "transfer" ? "phone" : "transfer")}>
            {shownMode === "transfer" ? "Pay on your phone instead" : "Back to bank transfer"}
          </KioskButton>
        )}
        <KioskButton block variant="utility" disabled={busy} onClick={() => setConfirmBar(true)}>
          Pay at the bar
        </KioskButton>
        {mismatch && (
          <KioskButton block variant="utility" disabled={busy} onClick={cancel}>
            Cancel order
          </KioskButton>
        )}
      </div>

      {barDialog}

      {stillPaying !== null && (
        <KioskDialog label="Still paying?">
          <DialogTitle>Still paying?</DialogTitle>
          <p className="text-[1.08rem] text-muted">
            It&apos;s been 5 minutes. Tap below to keep this order open, or it will be cancelled in{" "}
            <b className="tnum text-fg">
              {Math.floor(stillPaying / 60)}:{String(stillPaying % 60).padStart(2, "0")}
            </b>
            .
          </p>
          <div className="mt-[1.55rem] flex flex-col gap-[0.52rem]">
            <KioskButton block onClick={() => setStillPaying(null)}>
              I&apos;m still paying
            </KioskButton>
            <KioskButton block variant="utility" disabled={busy} onClick={cancel}>
              Cancel order
            </KioskButton>
          </div>
        </KioskDialog>
      )}
    </KioskPage>
  );
}

function TransferCard({ payment, transfer, online }: { payment: KioskPayment; transfer: NonNullable<KioskPayment["transfer"]>; online: boolean }) {
  return (
    <section className="flex flex-col gap-[1.16rem] rounded-[1.03rem] border border-line bg-surface p-[1.8rem]">
      <div className="text-[1.42rem] font-bold">
        Transfer exactly <span className="tnum text-gold">{formatNaira(payment.totalKobo)}</span> to:
      </div>
      <Field label="Bank" value={transfer.bank} className="text-[1.55rem]" />
      <Field label="Account number" value={groupAccount(transfer.account)} className="text-[3.75rem] leading-[1.1] tracking-[0.14em]" />
      <Field label="Account name" value={transfer.accountName} className="text-[1.42rem]" />
      <div className="border-t border-line" />
      <Countdown until={transfer.expiresAt} />
      <Waiting online={online}>Waiting for your transfer…</Waiting>
    </section>
  );
}

/** 7821004592 → 7821 004 592, easier to read across a room. */
function groupAccount(account: string) {
  const d = account.replace(/\s/g, "");
  return d.length === 10 ? `${d.slice(0, 4)}  ${d.slice(4, 7)}  ${d.slice(7)}` : account;
}

function Field({ label, value, className }: { label: string; value: string; className: string }) {
  return (
    <div>
      <div className="mb-[0.26rem] text-[0.82rem] font-semibold text-muted">{label}</div>
      <div className={`tnum font-bold ${className}`}>{value}</div>
    </div>
  );
}

function Waiting({ online, children }: { online: boolean; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-[0.52rem] text-[1.08rem] text-[#e8e4da]" role="status">
      <span className="size-[0.78rem] shrink-0 animate-pulse rounded-full bg-gold shadow-[0_0_0_0.26rem_#252013]" />
      {online ? children : "Reconnecting… your payment will still go through."}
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
    <div className="flex items-center gap-[0.43rem] text-[1.08rem] font-semibold text-gold">
      <IconClock className="size-[1.2rem]" />
      {left > 0 ? (
        <span className="tnum">
          This account closes in {mm}:{String(ss).padStart(2, "0")}
        </span>
      ) : (
        <span className="text-warn">This account has closed. Pay on your phone instead, or at the bar.</span>
      )}
    </div>
  );
}

/** Demo only (no Paystack keys yet): stands in for Paystack's confirmation, including a transfer of the wrong amount. */
function Simulator({ reference, onPaid }: { reference: string; onPaid: () => void }) {
  const [busy, start] = useTransition();
  const pay = (method: "card" | "transfer" | "short") =>
    start(async () => {
      await simulateKioskPayment(reference, method === "short" ? "transfer" : method, { short: method === "short" });
      onPaid();
    });
  const btn = "rounded-[0.43rem] bg-overlay px-3 py-2 text-[0.7rem] font-medium text-[#e8e4da] active:opacity-75 disabled:opacity-50";
  return (
    <div className="mt-[0.69rem] flex items-center justify-between gap-3 rounded-[0.6rem] border border-dashed border-line-strong px-4 py-2">
      <span className="text-[0.7rem] text-subtle">Demo mode · no real payment</span>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={busy} onClick={() => pay("card")}>
          Simulate card payment
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => pay("transfer")}>
          Simulate transfer
        </button>
        <button type="button" className={btn} disabled={busy} onClick={() => pay("short")}>
          Simulate wrong amount
        </button>
      </div>
    </div>
  );
}
