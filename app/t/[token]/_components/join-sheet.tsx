"use client";

import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { formatLocal, toE164 } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { joinTable, lookupName } from "../actions";

type Props = {
  token: string;
  tableNumber: number;
  scanId: string | null;
  /** What happens after joining, shown on the button: "Join and send order". */
  actionLabel: string;
  onJoined: () => void;
};

/** T-02: name and phone once, then the table's tab or a private one. Nothing else is collected. */
export function JoinSheet({ token, tableNumber, scanId, actionLabel, onJoined }: Props) {
  const [digits, setDigits] = useState("");
  const [name, setName] = useState("");
  const [known, setKnown] = useState<{ phone: string; name: string } | null>(null);
  const [type, setType] = useState<"shared" | "private">("shared");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const phone = toE164(digits);
  const welcomeBack = known && known.phone === phone ? known.name : null;
  const ready = Boolean(phone && name.trim());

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
    if (!ready || pending) return;
    setError(null);
    start(async () => {
      const res = await joinTable({ token, name: name.trim(), phone: phone!, type, scanId });
      if (res.ok) onJoined();
      else setError(res.message);
    });
  };

  return (
    <form
      className="flex flex-col gap-5 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
      <div>
        <h2 className="text-xl font-semibold tracking-tight">Join Table {tableNumber}</h2>
        <p className="mt-1 text-sm text-muted">Just once. Your name labels your items so the team knows who ordered what.</p>
      </div>

      <label className="block">
        <span className="text-sm font-medium text-muted">Phone number</span>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={formatLocal(digits)}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 11))}
          placeholder="0803 123 4567"
          className="tnum mt-1.5 h-13 w-full rounded-xl border border-transparent bg-raised px-4 text-lg outline-none placeholder:text-subtle focus:border-gold/60"
        />
        {welcomeBack && (
          <span className="mt-1.5 block text-sm text-muted">
            Welcome back, <span className="font-semibold text-fg">{welcomeBack}</span>.
          </span>
        )}
      </label>

      <label className="block">
        <span className="text-sm font-medium text-muted">Your name</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, 40))}
          autoComplete="given-name"
          placeholder="First name or nickname"
          className="mt-1.5 h-13 w-full rounded-xl border border-transparent bg-raised px-4 text-lg outline-none placeholder:text-subtle focus:border-gold/60"
        />
      </label>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium text-muted">Which bill?</legend>
        <Choice active={type === "shared"} onClick={() => setType("shared")} title="The table's tab" body="Everyone at the table orders on one bill. You can split it at the end." />
        <Choice active={type === "private"} onClick={() => setType("private")} title="My own tab" body="Only your orders. You pay your own bill." />
      </fieldset>

      {error && <p className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <Button type="submit" size="lg" block disabled={!ready || pending}>
        {pending ? "Joining…" : actionLabel}
      </Button>
      <p className="-mt-2 text-center text-xs text-subtle">We only use your number to find your tab and rewards. No messages unless you ask.</p>
    </form>
  );
}

function Choice({ active, onClick, title, body }: { active: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("rounded-xl border px-4 py-3 text-left transition", active ? "border-gold bg-gold-soft" : "border-transparent bg-raised")}
    >
      <span className={cn("block font-semibold", active && "text-gold")}>{title}</span>
      <span className="mt-0.5 block text-sm text-muted">{body}</span>
    </button>
  );
}
