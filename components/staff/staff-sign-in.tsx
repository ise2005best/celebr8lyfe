"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Keypad } from "@/components/ui/keypad";
import { cn } from "@/lib/cn";
import { staffSignIn } from "@/app/staff-actions";
import { unlockSound } from "./use-alert-sound";
import { Wordmark } from "@/components/ui/wordmark";

type Member = { id: string; name: string; role: string };

const SCREEN_LABEL = { waiter: "Waiter", bar: "Bar", kitchen: "Kitchen", reservations: "Reservations" } as const;
const PIN_LENGTH = 4;

/**
 * "Who's serving?", as the Figma (20 Dec): tap your name, then your 4-digit PIN on the keypad. It signs in by itself at
 * the fourth digit (Sign in does the same). Used on the waiter tablet and the bar and kitchen screens.
 */
export function StaffSignIn({ screen, staff }: { screen: keyof typeof SCREEN_LABEL; staff: Member[] }) {
  const router = useRouter();
  const [who, setWho] = useState<Member | null>(staff.length === 1 ? staff[0] : null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (full: string) => {
    if (!who || full.length !== PIN_LENGTH) return;
    unlockSound();
    start(async () => {
      const res = await staffSignIn({ staffId: who.id, pin: full, screen });
      if (res.ok) router.refresh();
      else {
        setError(res.code === "wrong_pin" ? "Invalid PIN. Try again." : res.message);
        setPin("");
      }
    });
  };

  const digit = (d: string) => {
    if (!who || pending || pin.length >= PIN_LENGTH) return;
    const next = pin + d;
    setError(null);
    setPin(next);
    if (next.length === PIN_LENGTH) submit(next);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line px-5 py-3">
        <Wordmark className="text-[22px]" />
      </header>
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-8 pb-10 pt-8 landscape:pb-6 landscape:pt-5">
        <p className="flex items-center gap-2 text-sm font-medium text-gold">
          <span className="h-px w-4 bg-gold" />
          {SCREEN_LABEL[screen]}
        </p>
        <h1 className="mt-2 font-display text-[3rem] leading-none tracking-tight">Who&apos;s serving?</h1>
        <p className="mt-2 text-muted">Select your name and enter your PIN</p>
        <div className="mt-5 flex flex-wrap gap-3">
          {staff.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setWho(m);
                setPin("");
                setError(null);
              }}
              aria-pressed={who?.id === m.id}
              className={cn("min-h-12 min-w-28 rounded-xl px-5 text-base font-medium active:opacity-75", who?.id === m.id ? "bg-gold text-black" : "border border-gold-line bg-card text-fg")}
            >
              {m.name}
              {m.role === "manager" && <span className={who?.id === m.id ? "text-black/60" : "text-muted"}> · Manager</span>}
            </button>
          ))}
        </div>

        <div className={cn("mx-auto mt-8 flex flex-col items-center transition-opacity landscape:mt-4", !who && "opacity-40")}>
          <div className="flex gap-3" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`} role="img">
            {Array.from({ length: PIN_LENGTH }, (_, i) => (
              <span key={i} className={cn("flex size-14 landscape:size-12 items-center justify-center rounded-xl border bg-card", error ? "border-bad" : i < pin.length ? "border-gold" : "border-gold-line")}>
                {i < pin.length && <span className="size-3 rounded-full bg-fg" />}
              </span>
            ))}
          </div>
          <p role="alert" className="mt-2 min-h-5 text-center text-sm text-bad">
            {pending ? <span className="text-muted">Checking…</span> : (error ?? (!who ? <span className="text-muted">Choose your name first</span> : null))}
          </p>
          <Keypad
            className="mt-3 grid-cols-[repeat(3,5rem)] gap-4 landscape:mt-2 landscape:grid-cols-[repeat(3,4rem)] landscape:gap-3"
            keyClassName="aspect-square text-3xl font-normal"
            onDigit={digit}
            onBackspace={() => setPin((p) => p.slice(0, -1))}
            extra={{ label: "Clear", onPress: () => setPin("") }}
          />
          <button
            type="button"
            disabled={!who || pin.length !== PIN_LENGTH || pending}
            onClick={() => submit(pin)}
            className="mt-6 min-h-12 w-56 rounded-xl landscape:mt-4 bg-gold text-base font-medium text-black active:opacity-80 disabled:bg-raised disabled:text-subtle"
          >
            Sign in
          </button>
        </div>
      </div>
    </div>
  );
}
