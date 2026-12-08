"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Keypad } from "@/components/ui/keypad";
import { cartToOrderLines, type Cart } from "@/components/ordering/use-cart";
import type { KioskOrderView } from "@/lib/data/kiosk";
import { formatNaira } from "@/lib/money";
import { formatLocal, toE164 } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { getKioskOrderStatus, lookupGuestName, placeKioskOrder, type PlacedKioskOrder } from "../actions";

type Props = {
  cart: Cart;
  tables: number[];
  onPlaced: (order: PlacedKioskOrder, guestName: string, payAtBarView?: KioskOrderView) => void;
};

/** K-04 quick checkout: phone (returning guests are recognised), name, and where you're sitting. */
export function CheckoutScreen({ cart, tables, onPlaced }: Props) {
  const [digits, setDigits] = useState("");
  const [name, setName] = useState("");
  const [known, setKnown] = useState<{ phone: string; name: string } | null>(null);
  const [seat, setSeat] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameRef = useRef<HTMLInputElement>(null);

  const phone = toE164(digits);
  const welcomeBack = known && known.phone === phone ? known.name : null;
  const ready = Boolean(phone && name.trim() && seat);

  // Recognise a returning guest as soon as the number is complete.
  useEffect(() => {
    if (!phone) return;
    let live = true;
    lookupGuestName(phone).then((res) => {
      if (!live || !res.ok || !res.data) return;
      setKnown({ phone, name: res.data });
      setName((current) => current || res.data!);
    });
    return () => {
      live = false;
    };
  }, [phone]);

  const submit = (payAtBar: boolean) => {
    if (!ready || pending) return;
    setError(null);
    start(async () => {
      const res = await placeKioskOrder({ name: name.trim(), phone: phone!, seat: seat!, payAtBar, lines: cartToOrderLines(cart.lines) });
      if (!res.ok) {
        setError(res.message);
        return;
      }
      if (payAtBar) {
        const view = await getKioskOrderStatus(res.data.orderId);
        if (view.ok && view.data) onPlaced(res.data, name.trim(), view.data);
        return;
      }
      onPlaced(res.data, name.trim());
    });
  };

  const digitStyle = "tnum whitespace-nowrap text-[2rem] font-semibold";

  return (
    <div className="flex min-h-full flex-col gap-10 px-10 py-8">
      <section>
        <Label n={1}>Your phone number</Label>
        <div className="mt-4 grid grid-cols-[1fr_auto] items-start gap-8">
          <div>
            <div className={cn("flex min-h-[5.5rem] items-center rounded-xl border bg-surface px-5", phone ? "border-gold/60" : "border-transparent")}>
              {digits ? <span className={digitStyle}>{formatLocal(digits)}</span> : <span className={cn(digitStyle, "text-subtle")}>0800 000 0000</span>}
            </div>
            <p className="mt-3 text-base text-muted">
              {welcomeBack ? (
                <span className="text-fg">
                  Welcome back, <strong>{welcomeBack}</strong>.
                </span>
              ) : (
                "So we can call your order. We never share it."
              )}
            </p>
          </div>
          <Keypad
            className="w-[18rem]"
            keyClassName="text-[1.75rem]"
            onDigit={(d) => setDigits((s) => (s.length < 11 ? s + d : s))}
            onBackspace={() => setDigits((s) => s.slice(0, -1))}
            extra={{ label: "Clear", onPress: () => setDigits("") }}
          />
        </div>
      </section>

      <section>
        <Label n={2}>Your name</Label>
        <input
          ref={nameRef}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="off"
          autoCorrect="off"
          enterKeyHint="done"
          placeholder="First name or nickname"
          className="mt-4 h-[5.5rem] w-full rounded-xl border border-transparent bg-surface px-6 text-[2rem] font-semibold outline-none placeholder:font-normal placeholder:text-subtle focus:border-gold/60"
        />
      </section>

      <section>
        <Label n={3}>Where are you?</Label>
        <div className="mt-4 grid grid-cols-6 gap-3">
          <SeatButton active={seat === "bar"} onClick={() => setSeat("bar")} className="col-span-2">
            At the bar
          </SeatButton>
          {tables.map((n) => (
            <SeatButton key={n} active={seat === String(n)} onClick={() => setSeat(String(n))}>
              <span className="text-base font-normal text-current/60">Table</span> {n}
            </SeatButton>
          ))}
        </div>
      </section>

      {error && <div className="rounded-md border border-bad/40 bg-bad/10 px-6 py-4 text-lg text-bad">{error}</div>}

      <div className="mt-auto flex flex-col gap-4 pt-4">
        <Button size="xl" block disabled={!ready || pending} onClick={() => submit(false)}>
          {pending ? "One moment…" : `Continue to payment · ${formatNaira(cart.totalKobo)}`}
        </Button>
        <Button variant="ghost" size="lg" block disabled={!ready || pending} onClick={() => submit(true)}>
          Pay at the bar instead
        </Button>
      </div>
    </div>
  );
}

function Label({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
      <span className="tnum flex h-9 w-9 items-center justify-center rounded-lg bg-gold-soft text-base text-gold">{n}</span>
      {children}
    </h2>
  );
}

function SeatButton({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex min-h-[4.5rem] items-center justify-center gap-1.5 rounded-xl text-xl font-medium transition active:opacity-75",
        active ? "bg-gold text-black" : "bg-raised",
        className,
      )}
    >
      {children}
    </button>
  );
}
