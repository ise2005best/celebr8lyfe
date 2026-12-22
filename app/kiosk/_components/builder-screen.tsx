"use client";

import { useMemo, useState } from "react";
import { DrinkGlass } from "@/components/ordering/drink-glass";
import { IconCheck } from "@/components/ui/icons";
import { blockers, checkDrink, drinkPrice, toggleOption } from "@/lib/drinks";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { CartLine, DrinkOption } from "@/lib/types";
import { BottomBar, KioskButton, KioskPage } from "./chrome";

const STEPS = [
  { type: "base", title: "Base", hint: "Choose one" },
  { type: "flavour", title: "Flavours", hint: "Add as many as you like" },
  { type: "add_on", title: "Extras", hint: "Optional finishing touches" },
] as const;

/**
 * K-09 Create Your Drink (v2): the glass and running price on top, Base / Flavours / Extras as three tabs, options in
 * two columns. A pair that doesn't mix is greyed out with the reason. Next and Add to order sit in the bottom bar.
 */
export function BuilderScreen({
  options,
  rules,
  onBack,
  onAdd,
}: {
  options: DrinkOption[];
  rules: [string, string][];
  onBack: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
}) {
  const [selected, setSelected] = useState<string[]>([]);
  const [step, setStep] = useState(0);

  const chosen = useMemo(() => options.filter((o) => selected.includes(o.id)), [options, selected]);
  const price = drinkPrice(selected, options);
  const check = checkDrink(selected, options, rules);
  const current = STEPS[step];
  const stepOptions = options.filter((o) => o.type === current.type);
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "";
  const hasBase = chosen.some((o) => o.type === "base");

  const add = () => {
    if (!check.ok) return;
    const base = chosen.find((o) => o.type === "base")!;
    onAdd({
      optionIds: selected,
      name: `Create Your Drink · ${base.name}`,
      detail: chosen.filter((o) => o.type !== "base").map((o) => o.name).join(" · ") || "Just the base",
      unitPriceKobo: price,
      quantity: 1,
      photo: null,
    });
  };

  return (
    <KioskPage
      title="Create Your Drink"
      sub="Pick a base, add flavours and extras. Watch your glass fill up."
      onBack={onBack}
      footer={
        <BottomBar label="Your drink" amount={price}>
          {step < STEPS.length - 1 && (
            <KioskButton variant="tint" disabled={step === 0 && !hasBase} onClick={() => setStep(step + 1)}>
              Next: {STEPS[step + 1].title}
            </KioskButton>
          )}
          <KioskButton disabled={!check.ok} onClick={add}>
            Add to order
          </KioskButton>
        </BottomBar>
      }
    >
      <div className="flex shrink-0 flex-col items-center gap-[0.26rem] rounded-[0.86rem] bg-[radial-gradient(60%_60%_at_50%_45%,#2a2110,#0e0d0b)] p-[1.3rem]">
        <div className="[&>div]:h-[17rem] [&>div]:w-[14rem] tablet-portrait:[&>div]:h-[13rem] tablet-portrait:[&>div]:w-[11rem]">
          <DrinkGlass chosen={chosen} layout="kiosk" />
        </div>
        <div className="text-[0.82rem] text-muted">Your drink</div>
        <div className="tnum text-[1.81rem] font-bold leading-tight">{formatNaira(price)}</div>
        <div className="min-h-[1.3rem] text-center text-[0.9rem] text-muted">{chosen.map((o) => o.name).join(" · ") || "Nothing chosen yet"}</div>
      </div>

      <div className="mt-[1.16rem]">
        <div className="mb-[0.6rem] flex gap-[0.35rem]" role="tablist">
          {STEPS.map((s, i) => {
            const count = chosen.filter((o) => o.type === s.type).length;
            return (
              <button
                key={s.type}
                type="button"
                role="tab"
                aria-selected={i === step}
                onClick={() => setStep(i)}
                className={cn(
                  "flex h-[3.1rem] flex-1 items-center justify-center gap-[0.35rem] rounded-[0.52rem] text-[0.95rem] transition-opacity active:opacity-75",
                  i === step ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]",
                )}
              >
                {s.title}
                {count > 0 && <span className="tnum text-[0.78rem] opacity-80">{count}</span>}
              </button>
            );
          })}
        </div>
        <div className="mb-[0.26rem] text-[0.78rem] font-semibold text-muted">{current.hint}</div>
        <div className="grid grid-cols-2 gap-[0.43rem]">
          {stepOptions.map((option) => {
            const isOn = selected.includes(option.id);
            const blockedBy = isOn ? [] : blockers(option.id, selected, rules);
            // I-04: a choice stock can't cover is greyed out like a blocked pair, and says so.
          const soldOut = !isOn && option.soldOut !== null;
          const blocked = blockedBy.length > 0 || soldOut;
            return (
              <button
                key={option.id}
                type="button"
                disabled={blocked}
                aria-pressed={isOn}
                onClick={() => setSelected((s) => toggleOption(s, option, options, rules))}
                className={cn(
                  "flex min-h-[4.65rem] flex-col justify-center rounded-[0.6rem] p-[0.9rem] text-left transition-opacity active:opacity-75",
                  isOn ? "bg-gold-soft text-fg" : blocked ? "cursor-not-allowed bg-[#121110] text-subtle active:opacity-100" : "bg-raised text-fg",
                )}
              >
                <span className="flex w-full items-center">
                  <span className="text-[1.03rem] font-semibold leading-tight">{option.name}</span>
                  {isOn && <IconCheck className="ml-auto size-[1.1rem] shrink-0 text-gold" strokeWidth={2.4} />}
                </span>
                <span className="tnum text-[0.82rem] text-muted">
                  {soldOut ? "Sold out" : blocked ? `Doesn't go with ${blockedBy.map(nameOf).join(", ")}` : option.priceKobo ? `+ ${formatNaira(option.priceKobo)}` : "Included"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </KioskPage>
  );
}
