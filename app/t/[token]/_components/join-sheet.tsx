"use client";

import { useEffect, useState, useTransition } from "react";
import { formatLocal, toE164 } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { joinTable, lookupName } from "../actions";
import { Field, Handle, TButton } from "./ui";

type Props = {
  token: string;
  tableNumber: number;
  scanId: string | null;
  /** What happens after joining, shown on the button: "Join and send order". */
  actionLabel: string;
  onJoined: () => void;
};

/** T-02, as the Figma: a name (the phone number is optional) once, then a shared or individual tab. Nothing else is collected. */
export function JoinSheet({ token, tableNumber, scanId, actionLabel, onJoined }: Props) {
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
    <form
      className="flex flex-col pb-[max(11px,env(safe-area-inset-bottom))] pl-[15px] pr-[21px] tab:pb-[max(15px,env(safe-area-inset-bottom))] tab:pl-[30px] tab:pr-[67px]"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <Handle className="mt-[14px] tab:mt-[22.5px]" />
      <h2 className="trim mt-[15px] font-jakarta text-[20px] font-semibold leading-none text-white tab:mt-[17.5px] tab:text-[30px]">Join Table {tableNumber}</h2>
      <p className="trim mt-[10px] font-jakarta text-[10px] text-white/80 tab:mt-[18px] tab:text-[20px]">Just once. Your name labels your items so the team knows who ordered what.</p>

      <label className="mt-[24px] block tab:mt-[35px]">
        <span className="trim block font-jakarta text-[10px] text-white/80 tab:text-[20px]">
          Phone number <span className="text-white/50">(optional)</span>
        </span>
        <Field
          className="mt-[13px] tab:mt-[15px]"
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={formatLocal(digits)}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 11))}
          placeholder="0803 312 3131"
        />
      </label>
      <Hint show={Boolean(welcomeBack) || (showHints && !phoneOk)} tone={welcomeBack ? "ok" : "bad"}>
        {welcomeBack ? `Welcome back, ${welcomeBack}.` : "Enter the 11-digit phone number, like 0803 312 3131."}
      </Hint>

      <label className="block">
        <span className="trim block font-jakarta text-[10px] text-white/80 tab:text-[20px]">Your name</span>
        <Field className="mt-[13px] tab:mt-[15px]" value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoComplete="given-name" placeholder="First name or nickname" />
      </label>
      <Hint show={showHints && !name.trim()} tabTop="tab:top-[7px]">Add your name or a nickname.</Hint>

      <div role="group" aria-labelledby="which-tab">
        <p id="which-tab" className="trim font-jakarta text-[10px] text-white/80 tab:text-[20px]">
          Which tab?
        </p>
        <div className="mt-[12px] flex w-[calc(100%-6px)] flex-col gap-[10px] tab:mt-[15px] tab:w-full tab:flex-row tab:gap-[17px]">
          <Choice active={type === "shared"} onClick={() => setType("shared")} title="Shared tab" body="Everyone on the table orders on one tab. You can split it at the end." />
          <Choice active={type === "private"} onClick={() => setType("private")} title="Individual tab" body="Only your orders. You pay your own bill." />
        </div>
      </div>
      <Hint show={showHints && !type} small>
        Choose a tab to continue.
      </Hint>

      {error && <p className="trim mb-[10px] font-jakarta text-[10px] leading-[14px] text-remove tab:mb-[15px] tab:text-[20px] tab:leading-[25px]">{error}</p>}
      <TButton type="submit" tone={ready ? "gold" : "muted"} disabled={pending} className="h-[35px] w-full tab:h-[60px]">
        {pending ? "Joining…" : actionLabel}
      </TButton>
      <p className="trim mt-[13px] text-center font-jakarta text-[8px] text-white/50 tab:text-[12px]">Add your number to find your tab and rewards next time. No messages unless you ask.</p>
    </form>
  );
}

/** Space under a field for a hint; reserved even when empty so nothing moves. */
function Hint({ show, tone = "bad", small, tabTop, children }: { show: boolean; tone?: "bad" | "ok"; small?: boolean; tabTop?: string; children: React.ReactNode }) {
  return (
    <div className={cn("relative", small ? "h-[13px] tab:h-[23px]" : "h-[20px] tab:h-[30px]")} aria-live="polite">
      {show && <p className={cn("trim absolute left-0 top-[4px] font-jakarta text-[8px] tab:text-[12px]", tabTop ?? (small ? "tab:top-[4px]" : "tab:top-[6px]"), tone === "ok" ? "text-white/80" : "text-remove")}>{children}</p>}
    </div>
  );
}

function Choice({ active, onClick, title, body }: { active: boolean; onClick: () => void; title: string; body: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn("relative h-[55px] w-full rounded-[10px] bg-card text-left ring-1 ring-inset tab:h-[84px] tab:flex-1 tab:rounded-[20px]", active ? "ring-gold" : "ring-gold-line")}
    >
      <span className="trim absolute left-[23px] top-[16px] font-jakarta text-[10px] text-white tab:left-[22px] tab:top-[22px] tab:text-[20px]">{title}</span>
      <span className="trim absolute left-[23px] top-[33px] font-jakarta text-[8px] text-white/50 tab:left-[22px] tab:right-[22px] tab:top-[49px] tab:text-[12px] tab:leading-[15px]">{body}</span>
      <span className={cn("absolute right-[7px] top-[6px] size-[10px] rounded-full border tab:right-[11px] tab:top-[8px]", active ? "border-gold bg-gold" : "border-gold-line")} />
    </button>
  );
}
