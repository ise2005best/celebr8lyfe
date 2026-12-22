"use client";

import { useEffect, useState, useTransition } from "react";
import { IconCheck } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { formatLocal, toE164 } from "@/lib/phone";
import { joinTable, lookupName } from "../actions";
import { Btn, Card, Field, Label } from "./ui";

type Props = {
  token: string;
  tableNumber: number;
  scanId: string | null;
  /** What happens after joining, shown on the button: "Join and send order". */
  actionLabel: string;
  /** A line above the button, e.g. that the waiter confirms the first order. */
  note?: string;
  onJoined: () => void;
};

/**
 * T-02, as the v2 Figma ("Join Table N" on Your order): a name (the phone number is optional) once, then a shared or
 * individual tab, with neither chosen. Tapping the button too early says what's missing. Nothing else is collected.
 */
export function JoinForm({ token, tableNumber, scanId, actionLabel, note, onJoined }: Props) {
  const [digits, setDigits] = useState("");
  const [name, setName] = useState("");
  const [known, setKnown] = useState<{ phone: string; name: string } | null>(null);
  const [type, setType] = useState<"shared" | "private" | null>(null);
  const [showHints, setShowHints] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const phone = toE164(digits);
  const welcomeBack = known && known.phone === phone ? known.name : null;
  // The name and the tab are needed; the phone number is optional, but if it's typed it must be a whole number.
  const phoneOk = digits.length === 0 || Boolean(phone);
  const ready = Boolean(name.trim() && type && phoneOk);

  useEffect(() => {
    if (!phone) return;
    let live = true;
    lookupName(phone).then((res) => {
      if (!live || !res.ok || !res.data) return;
      setKnown({ phone, name: res.data });
      setName((n) => n || res.data!);
    });
    return () => {
      live = false;
    };
  }, [phone]);

  const submit = () => {
    if (pending) return;
    if (!ready || !type) {
      setShowHints(true);
      return;
    }
    setError(null);
    start(async () => {
      const res = await joinTable({ token, name: name.trim(), phone: phone ?? undefined, type, scanId });
      if (res.ok) onJoined();
      else setError(res.message);
    });
  };

  return (
    <Card className="p-[18px]">
      <form
        className="flex flex-col gap-[14px]"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 className="text-[16px] font-bold leading-[23.2px]">Join Table {tableNumber}</h2>

        <label className="block">
          <Label>Your name</Label>
          <Field className="mt-[6px]" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoComplete="given-name" placeholder="First name or nickname" />
          {showHints && !name.trim() && <Hint>Add your name or a nickname.</Hint>}
        </label>

        <label className="block">
          <Label>Phone number (optional)</Label>
          <Field
            className="mt-[6px]"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            value={formatLocal(digits)}
            onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 11))}
            placeholder="080…"
          />
          {welcomeBack ? (
            <p className="pt-[6px] text-[12px] leading-[17.4px] text-[#7fd3a0]">Welcome back, {welcomeBack}.</p>
          ) : showHints && !phoneOk ? (
            <Hint>Enter the 11-digit phone number, like 0803 312 3131.</Hint>
          ) : (
            <p className="pt-[6px] text-[12px] leading-[17.4px] text-faint">Without a phone number you can&apos;t collect points. We never message you.</p>
          )}
        </label>

        <div role="group" aria-labelledby="which-tab">
          <Label>
            <span id="which-tab">Which tab?</span>
          </Label>
          <div className="grid grid-cols-2 gap-[10px] pt-[6px]">
            <Choice active={type === "shared"} onClick={() => setType("shared")} title="Shared tab" body="One bill for the table. Pay once or split." />
            <Choice active={type === "private"} onClick={() => setType("private")} title="Individual tab" body="Only your orders. You pay for them yourself." />
          </div>
          {showHints && !type && <Hint>Choose Shared tab or Individual tab to join.</Hint>}
        </div>

        {note && <p className="text-[13px] leading-[18.85px] text-muted">{note}</p>}
        {error && <p className="text-[13px] leading-[18.85px] text-bad">{error}</p>}
        <Btn type="submit" disabled={pending} className={cn("w-full", !ready && "opacity-60")}>
          {pending ? "Joining…" : actionLabel}
        </Btn>
      </form>
    </Card>
  );
}

function Hint({ children }: { children: React.ReactNode }) {
  return (
    <p className="pt-[8px] text-[13px] leading-[18.85px] text-bad" aria-live="polite">
      {children}
    </p>
  );
}

function Choice({ active, onClick, title, body }: { active: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("relative flex flex-col items-start rounded-[14px] p-[14px] text-left active:opacity-85", active ? "bg-gold-soft ring-1 ring-inset ring-gold" : "bg-raised")}
    >
      <span className="pr-[18px] text-[14px] font-bold leading-[20.3px]">{title}</span>
      <span className="pt-[2px] text-[12px] leading-[17.4px] text-muted">{body}</span>
      {active && <IconCheck className="absolute right-[12px] top-[14px] size-[16px] text-gold" />}
    </button>
  );
}
