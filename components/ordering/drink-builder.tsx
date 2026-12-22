"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { DrinkGlass } from "@/components/ordering/drink-glass";
import { blockers, checkDrink, drinkPrice, toggleOption } from "@/lib/drinks";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { CartLine, DrinkOption } from "@/lib/types";

const STEPS = [
  { type: "base", title: "Base", hint: "Choose one" },
  { type: "flavour", title: "Flavours", hint: "Add as many as you like" },
  { type: "add_on", title: "Extras", hint: "Optional finishing touches" },
] as const;

type Props = {
  options: DrinkOption[];
  rules: [string, string][];
  onAdd: (line: Omit<CartLine, "key">) => void;
  /** kiosk: glass beside the options; phone: glass on top. */
  layout?: "kiosk" | "phone";
};

/** K-09 Create Your Drink: base, flavours and extras, each priced; the glass fills and the total runs as you choose. */
export function DrinkBuilder({ options, rules, onAdd, layout = "phone" }: Props) {
  const [selected, setSelected] = useState<string[]>([]);
  const [step, setStep] = useState(0);

  const chosen = useMemo(() => options.filter((o) => selected.includes(o.id)), [options, selected]);
  const price = drinkPrice(selected, options);
  const check = checkDrink(selected, options, rules);
  const current = STEPS[step];
  const stepOptions = options.filter((o) => o.type === current.type);
  const nameOf = (id: string) => options.find((o) => o.id === id)?.name ?? "";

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

  const glass = (
    <div className={cn("flex flex-col items-center", layout === "kiosk" ? "gap-4" : "gap-2")}>
      <DrinkGlass chosen={chosen} layout={layout} />
      <div className="text-center">
        <div className="text-sm text-muted">Your drink</div>
        <div className="tnum text-3xl font-semibold tracking-tight">{formatNaira(price)}</div>
        <div className="mt-1 min-h-[1.25rem] max-w-[18rem] text-sm text-muted">{chosen.map((o) => o.name).join(" · ") || "Nothing chosen yet"}</div>
      </div>
    </div>
  );

  return (
    <div className={cn("flex flex-col", layout === "kiosk" ? "gap-8 landscape:grid landscape:grid-cols-[20rem_1fr] landscape:items-start landscape:gap-12" : "gap-5")}>
      <div className={cn(layout === "kiosk" && "landscape:sticky landscape:top-6")}>{glass}</div>
      <div className={cn("flex flex-col", layout === "kiosk" ? "gap-8" : "gap-5")}>

      <div className="flex gap-1 rounded-xl bg-surface p-1" role="tablist">
        {STEPS.map((s, i) => {
          const count = chosen.filter((o) => o.type === s.type).length;
          return (
            <button
              key={s.type}
              role="tab"
              aria-selected={i === step}
              onClick={() => setStep(i)}
              className={cn(
                "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg text-base font-medium transition",
                i === step ? "bg-gold text-black" : "text-muted hover:text-fg",
              )}
            >
              <span>{s.title}</span>
              {count > 0 && <span className={cn("tnum rounded-full px-2 text-xs", i === step ? "bg-bg/10" : "bg-raised")}>{count}</span>}
            </button>
          );
        })}
      </div>

      <div>
        <div className="mb-3 text-sm text-muted">{current.hint}</div>
        <div className={cn("grid gap-3", layout === "kiosk" ? "grid-cols-3" : "grid-cols-2")}>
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
                  "relative flex min-h-[4.5rem] flex-col items-start justify-center rounded-xl border px-4 py-3 text-left transition active:opacity-75",
                  isOn ? "border-gold bg-gold-soft" : "border-transparent bg-raised hover:bg-overlay",
                  blocked && "cursor-not-allowed opacity-40 active:scale-100",
                )}
              >
                <span className="flex w-full items-center gap-2.5">
                  <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/20" style={{ background: option.color }} />
                  <span className="flex-1 text-base font-semibold leading-tight">{option.name}</span>
                  {isOn && <IconCheck className="h-5 w-5 shrink-0 text-gold" />}
                </span>
                <span className="mt-1 pl-6 text-sm text-muted tnum">
                  {soldOut ? "Sold out" : blocked ? `Doesn't go with ${blockedBy.map(nameOf).join(", ")}` : option.priceKobo ? `+ ${formatNaira(option.priceKobo)}` : "Included"}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex gap-3">
        {step < STEPS.length - 1 ? (
          <>
            <Button variant="primary" size={layout === "kiosk" ? "xl" : "lg"} block onClick={() => setStep(step + 1)} disabled={step === 0 && !chosen.some((o) => o.type === "base")}>
              Next: {STEPS[step + 1].title}
            </Button>
            {check.ok && (
              <Button variant="tint" size={layout === "kiosk" ? "xl" : "lg"} onClick={add} className="shrink-0">
                Add now
              </Button>
            )}
          </>
        ) : (
          <Button variant="primary" size={layout === "kiosk" ? "xl" : "lg"} block onClick={add} disabled={!check.ok}>
            {check.ok ? `Add to order · ${formatNaira(price)}` : "Pick a base first"}
          </Button>
        )}
      </div>
      </div>
    </div>
  );
}
