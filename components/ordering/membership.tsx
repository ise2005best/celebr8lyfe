"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Keypad } from "@/components/ui/keypad";
import { formatLocal, toE164 } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { lookupMember, type MemberView } from "@/app/membership-actions";

// K-10 / L-01: VIP membership and rewards. Dummy data at the demo; a "Coming soon" preview from launch until M3.
export const TIERS = [
  { name: "Classic", points: "0+", perks: ["Earn 1 point per ₦1,000 spent", "Birthday drink on us", "Member-only events"] },
  { name: "Gold", points: "2,000+", perks: ["Everything in Classic", "Skip the queue at the bar", "10% off bottles", "Priority bookings"] },
  { name: "Black", points: "8,000+", perks: ["Everything in Gold", "Reserved VIP seating", "Monthly tasting invitations", "A personal host on request"] },
];

export function Membership({ size = "phone" }: { size?: "kiosk" | "phone" }) {
  const kiosk = size === "kiosk";
  const [digits, setDigits] = useState("");
  const [member, setMember] = useState<MemberView | null | undefined>(undefined);
  const [pending, start] = useTransition();
  const phone = toE164(digits);

  const check = () =>
    phone &&
    start(async () => {
      const res = await lookupMember(phone);
      setMember(res.ok ? res.data : null);
    });

  return (
    <div className={cn("flex flex-col", kiosk ? "gap-10 px-10 py-8" : "gap-6 px-5 py-6")}>
      <div className="rounded-md border border-gold/30 bg-gold-soft px-5 py-3 text-sm text-gold">Preview with sample data. Membership launches soon.</div>

      <div className={cn("grid gap-4", kiosk ? "grid-cols-3" : "grid-cols-1")}>
        {TIERS.map((tier, i) => (
          <section key={tier.name} className={cn("flex flex-col gap-3 rounded-lg border p-6", i === 2 ? "border-gold/50 bg-surface" : "border-line bg-surface")}>
            <div>
              <h3 className="text-2xl font-semibold tracking-tight">{tier.name}</h3>
            </div>
            <div className="tnum text-sm text-muted">{tier.points} points</div>
            <ul className="mt-1 space-y-2 text-base">
              {tier.perks.map((p) => (
                <li key={p} className="flex gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-fg/50" />
                  {p}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="rounded-lg border border-line bg-surface p-6">
        <h3 className={cn("font-semibold tracking-tight", kiosk ? "text-2xl" : "text-xl")}>Check your points</h3>
        <p className="mt-1 text-muted">Members are recognised by phone number. No sign-up form.</p>
        {member ? (
          <div className="mt-6 flex flex-col gap-4">
            <div className="flex items-end justify-between">
              <div>
                <div className="text-muted">Hi {member.name}</div>
                <div className="text-3xl font-semibold tracking-tight">
                  {member.level} member
                </div>
              </div>
              <div className="text-right">
                <div className="tnum text-4xl font-semibold">{member.points.toLocaleString("en-NG")}</div>
                <div className="text-muted">points</div>
              </div>
            </div>
            {member.nextLevel && (
              <div>
                <div className="h-2 overflow-hidden rounded-full bg-raised">
                  <div className="h-full rounded-full bg-gold" style={{ width: `${Math.min(100, (member.points / member.nextLevel.points) * 100)}%` }} />
                </div>
                <div className="tnum mt-2 text-sm text-muted">
                  {(member.nextLevel.points - member.points).toLocaleString("en-NG")} points to {member.nextLevel.name}
                </div>
              </div>
            )}
            <Button variant="secondary" onClick={() => { setMember(undefined); setDigits(""); }}>
              Check another number
            </Button>
          </div>
        ) : (
          <div className={cn("mt-5 grid items-start gap-6", kiosk ? "grid-cols-[1fr_18rem]" : "grid-cols-1")}>
            <div className="flex flex-col gap-3">
              {kiosk ? (
                <div className="tnum flex min-h-[4.5rem] items-center rounded-md border border-line bg-raised px-5 text-[1.75rem] font-semibold">
                  {digits ? formatLocal(digits) : <span className="text-subtle">0800 000 0000</span>}
                </div>
              ) : (
                <input
                  inputMode="tel"
                  value={formatLocal(digits)}
                  onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").slice(0, 11))}
                  placeholder="0800 000 0000"
                  className="tnum h-14 rounded-xl border border-transparent bg-raised px-4 text-xl outline-none focus:border-gold/60"
                />
              )}
              {member === null && <p className="text-muted">No membership found for that number yet. You&apos;ll be invited after your first visit.</p>}
              <Button size={kiosk ? "xl" : "lg"} disabled={!phone || pending} onClick={check}>
                {pending ? "Checking…" : "Check points"}
              </Button>
            </div>
            {kiosk && (
              <Keypad
                onDigit={(d) => setDigits((s) => (s.length < 11 ? s + d : s))}
                onBackspace={() => setDigits((s) => s.slice(0, -1))}
                extra={{ label: "Clear", onPress: () => setDigits("") }}
              />
            )}
          </div>
        )}
      </section>
    </div>
  );
}
