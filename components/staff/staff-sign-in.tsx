"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Keypad } from "@/components/ui/keypad";
import { cn } from "@/lib/cn";
import { staffSignIn } from "@/app/staff-actions";
import { unlockSound } from "./use-alert-sound";

type Member = { id: string; name: string; role: string };

const ROLE_LABEL: Record<string, string> = { waiter: "Waiter", manager: "Manager", bar: "Bar", kitchen: "Kitchen" };
const PIN_LENGTH = 4;

/** Tap your name, then your 4-digit PIN. Used on the waiter tablet and the station screens. */
export function StaffSignIn({ screen, title, staff }: { screen: "waiter" | "bar" | "kitchen"; title: string; staff: Member[] }) {
  const router = useRouter();
  const [who, setWho] = useState<Member | null>(staff.length === 1 ? staff[0] : null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (full: string) => {
    if (!who) return;
    unlockSound();
    start(async () => {
      const res = await staffSignIn({ staffId: who.id, pin: full, screen });
      if (res.ok) router.refresh();
      else {
        setError(res.message);
        setPin("");
      }
    });
  };

  const digit = (d: string) => {
    if (pending || pin.length >= PIN_LENGTH) return;
    const next = pin + d;
    setError(null);
    setPin(next);
    if (next.length === PIN_LENGTH) submit(next);
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-10 px-8 py-10 landscape:flex-row landscape:gap-16">
      <div className="w-full max-w-md">
        <div className="text-lg font-semibold tracking-tight">
          Celebr8<span className="text-gold">Lyfe</span>
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-muted">Tap your name, then enter your PIN.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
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
              className={cn(
                "flex min-h-[4.5rem] flex-col items-start justify-center rounded-xl px-5 text-left transition active:opacity-75",
                who?.id === m.id ? "bg-gold text-black" : "bg-raised",
              )}
            >
              <span className="text-lg font-semibold leading-tight">{m.name}</span>
              <span className={cn("text-sm", who?.id === m.id ? "text-black/65" : "text-muted")}>{ROLE_LABEL[m.role] ?? m.role}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={cn("w-full max-w-sm transition-opacity", !who && "pointer-events-none opacity-35")}>
        <div className="mb-2 text-center text-sm text-muted">{who ? `PIN for ${who.name}` : "Choose your name first"}</div>
        <div className="mb-5 flex justify-center gap-3" aria-label={`${pin.length} of ${PIN_LENGTH} digits entered`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={cn("h-4 w-4 rounded-full", i < pin.length ? "bg-gold" : "bg-raised")} />
          ))}
        </div>
        <p role="alert" className="mb-3 min-h-6 text-center text-sm text-bad">
          {pending ? <span className="text-muted">Checking…</span> : error}
        </p>
        <Keypad onDigit={digit} onBackspace={() => setPin((p) => p.slice(0, -1))} extra={{ label: "Clear", onPress: () => setPin("") }} />
      </div>
    </div>
  );
}
