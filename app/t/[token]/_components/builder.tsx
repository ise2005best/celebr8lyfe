"use client";

import { useMemo, useState } from "react";
import { Glass } from "@/components/ordering/glass";
import { blockers, checkDrink, drinkPrice, toggleOption } from "@/lib/drinks";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { CartLine, DrinkOption } from "@/lib/types";
import { TButton, TitleRow } from "./ui";

const STEPS = [
  { type: "base", title: "Base", hint: "Choose one", chip: "w-[64px] tab:w-[138px]" },
  { type: "flavour", title: "Flavours", hint: "Add as many as you like", chip: "w-[77px] tab:w-[148px]" },
  { type: "add_on", title: "Extras", hint: "Add as many as you like", chip: "w-[66px] tab:w-[126px]" },
] as const;

type Props = {
  options: DrinkOption[];
  rules: [string, string][];
  onBack: () => void;
  onAdd: (line: Omit<CartLine, "key">) => void;
};

/**
 * T-03 / K-09 Create Your Drink on the table QR, as the Figma (20 Dec): the glass, the running price, three step chips,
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
    <div className="pb-[140px] pt-[30px] tab:pb-[220px] tab:pt-[55px]">
      <TitleRow title="Create Your Drink" onBack={onBack} />
      <div className="pl-[22px] pr-[21px] tab:pl-[52px] tab:pr-[48px]">
        <p className="trim mt-[6px] pl-[31px] font-jakarta text-[10px] text-white/80 tab:mt-[9px] tab:pl-[58px] tab:text-[20px]">Pick a base, add flavours and extras. Watch your glass fill up.</p>

        <div className="relative mx-auto mt-[34px] h-[313px] w-[216px] tab:mt-[97px] tab:h-[436px] tab:w-[301px]">
          <Glass chosen={chosen} className="h-full w-full" />
          {!hasBase && <span className="trim pointer-events-none absolute inset-x-0 top-[52%] text-center font-jakarta text-[16px] text-white/40 tab:text-[24px]">Pick a base</span>}
        </div>
        <div className="flex flex-col items-center text-center">
          <p className="trim font-jakarta text-[10px] text-white/50 tab:mt-[3px] tab:text-[20px]">Your drink</p>
          <p className="trim mt-[20px] font-jakarta text-[20px] font-semibold text-white tab:mt-[33px] tab:text-[30px]">{formatNaira(price)}</p>
          <p className="trim mt-[21px] max-w-full truncate-trim font-jakarta text-[10px] text-white/50 tab:mt-[33px] tab:text-[20px]">{chosen.map((o) => o.name).join(" · ") || "Nothing chosen yet"}</p>
        </div>

        <div className="mt-[23px] flex justify-between tab:mt-[79px]" role="tablist" aria-label="Steps">
          {STEPS.map((s, i) => (
            <button
              key={s.type}
              type="button"
              role="tab"
              aria-selected={i === step}
              onClick={() => (i === 0 || hasBase) && setStep(i)}
              className={cn(
                "relative flex h-[28px] items-center justify-center rounded-[5px] font-jakarta text-[10px] font-medium backdrop-blur-[1.5px] after:absolute after:-inset-y-[7px] after:inset-x-0 active:opacity-80 tab:h-[46px] tab:rounded-[10px] tab:text-[20px]",
                s.chip,
                i <= step ? "bg-gold text-[#0a0a0a]" : "border border-gold-line bg-card text-white/80",
              )}
            >
              <span className="trim">{s.title}</span>
            </button>
          ))}
        </div>

        <p className="trim mt-[35px] font-jakarta text-[10px] text-white tab:mt-[48px] tab:text-[20px]">{current.hint}</p>
        <div className="mt-[12px] grid grid-cols-2 gap-x-[11px] gap-y-[12px] tab:mt-[24px] tab:gap-x-[14px] tab:gap-y-[23px]">
          {stepOptions.map((option) => {
            const on = selected.includes(option.id);
            const blockedBy = on ? [] : blockers(option.id, selected, rules);
            const blocked = blockedBy.length > 0;
            return (
              <button
                key={option.id}
                type="button"
                disabled={blocked}
                aria-pressed={on}
                onClick={() => setSelected((s) => toggleOption(s, option, options, rules))}
                className={cn(
                  "relative h-[42px] rounded-[10px] border bg-card text-left active:opacity-80 disabled:cursor-not-allowed disabled:opacity-40 tab:h-[84px]",
                  on ? "border-gold" : "border-gold-line",
                )}
              >
                <span className="trim absolute left-[12px] right-[18px] top-[11px] truncate-trim font-jakarta text-[10px] font-medium text-white tab:left-[24px] tab:right-[34px] tab:top-[24px] tab:text-[20px]">{option.name}</span>
                <span className="trim absolute left-[12px] right-[8px] top-[23px] truncate-trim font-jakarta text-[8px] text-white/50 tab:left-[24px] tab:right-[14px] tab:top-[51px] tab:text-[12px]">
                  {blocked ? `Doesn’t go with ${blockedBy.map(nameOf).join(", ")}` : option.priceKobo ? `+  ${formatNaira(option.priceKobo)}` : "Included"}
                </span>
                <span className={cn("absolute right-[8px] top-[6px] size-[5px] rounded-full tab:right-[14px] tab:top-[9px] tab:size-[10px]", on ? "bg-gold" : "ring-[0.5px] ring-inset ring-white/50 tab:ring-1")} />
              </button>
            );
          })}
        </div>

        <div className="mt-[13px] flex gap-[8px] tab:mt-[26px] tab:gap-[23px]">
          {last ? (
            <TButton className="h-[35px] flex-1 tab:h-[63px]" disabled={!check.ok} onClick={add}>
              Add to order
            </TButton>
          ) : (
            <>
              <TButton className="h-[35px] flex-1 tab:h-[63px]" disabled={step === 0 && !hasBase} onClick={() => setStep(step + 1)}>
                Next: {STEPS[step + 1].title}
              </TButton>
              <TButton tone="card" className="h-[35px] w-[104px] tab:h-[63px] tab:w-[210px]" disabled={!check.ok} onClick={add}>
                Add to order
              </TButton>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
