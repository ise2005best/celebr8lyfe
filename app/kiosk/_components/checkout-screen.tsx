"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { Keypad } from "@/components/ui/keypad";
import { LetterKeyboard } from "@/components/ui/letter-keyboard";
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

/**
 * K-04 quick checkout, one question at a time: the phone number on a big keypad (optional since 19 Dec: Skip moves on;
 * a returning guest's name fills in by itself), then the name on a big on-screen keyboard, then one tap for where
 * you're sitting. Only the question being answered is open; tap an answered one to change it.
 */
export function CheckoutScreen({ cart, tables, onPlaced }: Props) {
  const [digits, setDigits] = useState("");
  const [name, setName] = useState("");
  const [known, setKnown] = useState<{ phone: string; name: string } | null>(null);
  const [seat, setSeat] = useState<string | null>(null);
  const [active, setActive] = useState<"phone" | "name" | null>("phone");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const nameRef = useRef(name);
  useEffect(() => {
    nameRef.current = name;
  }, [name]);

  const phone = toE164(digits);
  const welcomeBack = known && known.phone === phone ? known.name : null;
  // The number is optional, but a half-typed one has to be finished or cleared.
  const phoneOk = digits.length === 0 || Boolean(phone);
  const ready = Boolean(phoneOk && name.trim() && seat);

  // Recognise a returning guest as soon as the number is complete: their name fills in and that step is done.
  useEffect(() => {
    if (!phone) return;
    let live = true;
    lookupGuestName(phone).then((res) => {
      if (!live || !res.ok || !res.data) return;
      const found = res.data;
      setKnown({ phone, name: found });
      if (nameRef.current.trim()) return; // they've started typing a name: leave it alone
      setName(found);
      setActive((a) => (a === "name" ? null : a));
    });
    return () => {
      live = false;
    };
  }, [phone]);

  const typeDigit = (d: string) => {
    const next = digits.length < 11 ? digits + d : digits;
    setDigits(next);
    if (toE164(next)) setActive(name.trim() ? null : "name"); // number complete: on to the name
  };

  const typeName = (fn: (s: string) => string) =>
    setName((s) => {
      const next = fn(s).slice(0, 40);
      return next.replace(/(^|\s)(\p{L})/gu, (m) => m.toUpperCase()); // Ada Okafor, not ada okafor
    });

  const submit = (payAtBar: boolean) => {
    if (!ready || pending) return;
    setError(null);
    start(async () => {
      const res = await placeKioskOrder({ name: name.trim(), phone: phone ?? undefined, seat: seat!, payAtBar, lines: cartToOrderLines(cart.lines) });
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
    <div className="flex min-h-full flex-col gap-8 px-10 py-8">
      <section>
        <Label n={1} done={phoneOk && active !== "phone"}>
          Your phone number <span className="font-normal text-muted">(optional)</span>
        </Label>
        {active === "phone" ? (
          <div className="mt-4 grid grid-cols-[1fr_auto] items-start gap-8">
            <div>
              <div className={cn("flex min-h-[5.5rem] items-center rounded-xl border bg-surface px-5", phone ? "border-gold/60" : "border-gold/30")}>
                {digits ? <span className={digitStyle}>{formatLocal(digits)}</span> : <span className={cn(digitStyle, "text-subtle")}>0800 000 0000</span>}
              </div>
              <p className="mt-3 text-base text-muted">Add it to earn membership points and be recognised next time. We never share it.</p>
              {digits.length === 0 && (
                <Button variant="tint" size="xl" className="mt-6 w-full" onClick={() => setActive(name.trim() ? null : "name")}>
                  Skip
                </Button>
              )}
            </div>
            <Keypad
              className="w-[18rem]"
              keyClassName="text-[1.75rem]"
              onDigit={typeDigit}
              onBackspace={() => setDigits((s) => s.slice(0, -1))}
              extra={{ label: "Clear", onPress: () => setDigits("") }}
            />
          </div>
        ) : (
          <Answer label="Your phone number" onChange={() => setActive("phone")} placeholder="Skipped. Tap to add your number">
            {digits ? formatLocal(digits) : null}
          </Answer>
        )}
        {!phoneOk && active !== "phone" && <p className="mt-3 text-lg text-bad">Finish the 11-digit number, or clear it to skip.</p>}
        {welcomeBack && active !== "phone" && (
          <p className="mt-3 text-lg">
            Welcome back, <strong>{welcomeBack}</strong>.
          </p>
        )}
      </section>

      <section>
        <Label n={2} done={Boolean(name.trim()) && active !== "name"}>
          Your name
        </Label>
        {active === "name" ? (
          <div className="mt-4 flex flex-col gap-4">
            <input
              value={name}
              onChange={(e) => typeName(() => e.target.value)}
              inputMode="none"
              maxLength={40}
              autoComplete="off"
              autoCorrect="off"
              placeholder="First name or nickname"
              className="h-[5.5rem] w-full rounded-xl border border-gold/60 bg-surface px-6 text-[2rem] font-semibold outline-none placeholder:font-normal placeholder:text-subtle"
            />
            <LetterKeyboard
              onLetter={(l) => typeName((s) => s + l.toLowerCase())}
              onBackspace={() => typeName((s) => s.slice(0, -1))}
              onSpace={() => typeName((s) => (s && !s.endsWith(" ") ? s + " " : s))}
              onDone={() => setActive(null)}
              doneDisabled={!name.trim()}
            />
          </div>
        ) : (
          <Answer label="Your name" onChange={() => setActive("name")} placeholder="Tap to type your name">
            {name.trim() || null}
          </Answer>
        )}
      </section>

      <section>
        <Label n={3} done={Boolean(seat)}>
          Where are you?
        </Label>
        <div className="mt-4 grid grid-cols-6 gap-3">
          <SeatButton active={seat === "bar"} onClick={() => (setSeat("bar"), setActive(null))} className="col-span-2">
            At the bar
          </SeatButton>
          {tables.map((n) => (
            <SeatButton key={n} active={seat === String(n)} onClick={() => (setSeat(String(n)), setActive(null))}>
              <span className="text-base font-normal text-current/60">Table</span> {n}
            </SeatButton>
          ))}
        </div>
      </section>

      {error && <div className="rounded-md border border-bad/40 bg-bad/10 px-6 py-4 text-lg text-bad">{error}</div>}

      <div className="mt-auto grid grid-cols-[1fr_2fr] gap-4 pt-4">
        <Button variant="tint" size="xl" disabled={!ready || pending} onClick={() => submit(true)}>
          Pay at the bar
        </Button>
        <Button size="xl" disabled={!ready || pending} onClick={() => submit(false)}>
          {pending ? "One moment…" : `Continue to payment · ${formatNaira(cart.totalKobo)}`}
        </Button>
      </div>
    </div>
  );
}

/** An answered question, shown compact; tap to change it. */
function Answer({ label, children, placeholder, onChange }: { label: string; children: string | null; placeholder: string; onChange: () => void }) {
  return (
    <button
      type="button"
      onClick={onChange}
      aria-label={children ? `${label}: ${children}. Change` : `${label}: ${placeholder}`}
      className="mt-4 flex min-h-[5rem] w-full items-center justify-between gap-4 rounded-xl bg-surface px-6 text-left active:opacity-75"
    >
      {children ? <span className="tnum text-[1.75rem] font-semibold">{children}</span> : <span className="text-xl text-subtle">{placeholder}</span>}
      <span className="shrink-0 rounded-lg bg-raised px-4 py-2 text-base font-medium text-muted">{children ? "Change" : "Enter"}</span>
    </button>
  );
}

function Label({ n, done, children }: { n: number; done?: boolean; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
      <span className={cn("tnum flex h-9 w-9 items-center justify-center rounded-lg text-base", done ? "bg-gold text-black" : "bg-gold-soft text-gold")}>
        {done ? <IconCheck className="h-5 w-5" aria-label="Done" /> : n}
      </span>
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
