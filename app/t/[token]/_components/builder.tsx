"use client";

import { useMemo, useState } from "react";
import { Glass } from "@/components/ordering/glass";
import { blockers, checkDrink, drinkPrice, toggleOption } from "@/lib/drinks";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { CartLine, DrinkOption } from "@/lib/types";
import { IconCheck } from "@/components/ui/icons";
import { Btn, Page, TitleRow } from "./ui";

const STEPS = [
  { type: "base", title: "Base", hint: "Choose one" },
  { type: "flavour", title: "Flavours", hint: "Add as many as you like" },
  { type: "add_on", title: "Extras", hint: "Add as many as you like" },
] as const;

type Props = {
  options: DrinkOption[];
  rules: [string, string][];
  onBack: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
};

/**
 * T-03 / K-09 Create Your Drink on the table QR, as the v2 Figma (22 Dec): the glass, the running price, three step tabs,
 * the step's options in two columns, then Next and Add to order. Blocked pairs are greyed out both ways, as at the kiosk.
 */
export function TableBuilder({ options, rules, onBack, onAdd }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [step, setStep] = useState(0);

  const chosen = useMemo(() => options.filter((o) => selected.includes(o.id)), [options, selected]);
  const price = drinkPrice(selected, options);
  const check = checkDrink(selected, options, rules);
  const hasBase = chosen.some((o) => o.type === "base");
  const current = STEPS[step];
  const stepOptions = options.filter((o) => o.type === current.type);
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "";
  const last = step === STEPS.length - 1;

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
    setSelected([]);
    setStep(0);
  };

  return (
    <Page>
      <TitleRow title="Create Your Drink" onBack={onBack} sub="Pick a base, add flavours and extras. Watch your glass fill up." />

      <div className="mt-[20px] flex flex-col items-center rounded-[20px] bg-[radial-gradient(ellipse_at_50%_35%,#2a2415_0%,#141311_62%)] px-[16px] pb-[24px] pt-[24px] tab:pb-[28px] tab:pt-[32px]">
        <div className="relative h-[180px] w-[124px] tab:h-[240px] tab:w-[166px]">
          <Glass chosen={chosen} className="h-full w-full" />
          {!hasBase && <span className="pointer-events-none absolute inset-x-0 top-[52%] text-center text-[13px] text-subtle">Pick a base</span>}
        </div>
        <p className="pt-[16px] text-[13px] leading-[18.85px] text-muted">Your drink</p>
        <p className="pt-[6px] text-[28px] font-bold leading-[40.6px] text-fg">{formatNaira(price)}</p>
        <p className="max-w-full truncate pt-[6px] text-[14px] leading-[20.3px] text-muted">{chosen.map((o) => o.name).join(" · ") || "Nothing chosen yet"}</p>
      </div>

      <div className="grid grid-cols-3 gap-[10px] pt-[16px]" role="tablist" aria-label="Steps">
        {STEPS.map((s, i) => (
          <button
            key={s.type}
            type="button"
            role="tab"
            aria-selected={i === step}
            onClick={() => (i === 0 || hasBase) && setStep(i)}
            className={cn("h-[48px] rounded-[12px] text-[15px] font-medium active:opacity-80", i === step ? "bg-gold-soft text-gold" : "bg-[#1f1d19] text-[#e8e4da]")}
          >
            {s.title}
          </button>
        ))}
      </div>

      <p className="pt-[18px] text-[12px] font-semibold leading-[17.4px] text-muted">{current.hint}</p>
      <div className="grid grid-cols-2 gap-[10px] pt-[8px]">
        {stepOptions.map((option) => {
          const on = selected.includes(option.id);
          const blockedBy = on ? [] : blockers(option.id, selected, rules);
          // I-04: a choice stock can't cover is greyed out like a blocked pair, and says so.
          const soldOut = !on && option.soldOut !== null;
          const blocked = blockedBy.length > 0 || soldOut;
          return (
            <button
              key={option.id}
              type="button"
              disabled={blocked}
              aria-pressed={on}
              onClick={() => setSelected((s) => toggleOption(s, option, options, rules))}
              className={cn("relative min-h-[70px] rounded-[14px] px-[14px] py-[13px] text-left active:opacity-80 disabled:cursor-not-allowed", on ? "bg-gold-soft" : "bg-raised")}
            >
              <span className={cn("block truncate pr-[22px] text-[15px] font-semibold leading-[21.75px]", blocked ? "text-subtle" : "text-fg")}>{option.name}</span>
              <span className={cn("block truncate text-[13px] leading-[18.85px]", blocked ? "text-subtle" : "text-muted")}>
                {soldOut ? "Sold out" : blocked ? `Doesn’t go with ${blockedBy.map(nameOf).join(", ")}` : option.priceKobo ? `+ ${formatNaira(option.priceKobo)}` : "Included"}
              </span>
              {on && <IconCheck className="absolute right-[14px] top-[14px] size-[16px] text-gold" />}
            </button>
          );
        })}
      </div>

      <div className="flex gap-[10px] pt-[16px]">
        {!last && (
          <Btn variant="tint" className="flex-1" disabled={step === 0 && !hasBase} onClick={() => setStep(step + 1)}>
            Next: {STEPS[step + 1].title}
          </Btn>
        )}
        <Btn className="flex-1" disabled={!check.ok} onClick={add}>
          Add to order
        </Btn>
      </div>
    </Page>
  );
}
