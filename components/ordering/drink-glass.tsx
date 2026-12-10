"use client";

import type { DrinkOption } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Glass } from "./glass";

/** K-09 glass, sized for the screen. The glass follows the base and fills as choices are made. */
export function DrinkGlass({ chosen, layout }: { chosen: DrinkOption[]; layout: "kiosk" | "phone" }) {
  const base = chosen.some((o) => o.type === "base");
  return (
    <div className={cn("relative mx-auto", layout === "kiosk" ? "h-[24rem] w-[20rem]" : "h-60 w-full max-w-[17rem]")}>
      <Glass chosen={chosen} className="h-full w-full" />
      {!base && <span className="pointer-events-none absolute inset-x-0 bottom-[38%] text-center text-sm text-white/40">Pick a base</span>}
    </div>
  );
}
