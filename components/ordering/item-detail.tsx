"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { Stepper } from "@/components/ui/stepper";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { MenuItem } from "@/lib/types";

type Props = {
  item: MenuItem;
  onAdd: (quantity: number, notes?: string) => void;
  size?: "kiosk" | "phone";
  allowNotes?: boolean;
  featuredHeadline?: string;
};

/** K-03 drink page: photo, description, ingredients, story, price, add to order. */
export function ItemDetail({ item, onAdd, size = "phone", allowNotes, featuredHeadline }: Props) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const kiosk = size === "kiosk";

  return (
    <div className={cn("flex flex-col", kiosk && "landscape:grid landscape:grid-cols-2 landscape:grid-rows-[1fr_auto]")}>
      <Photo
        photo={item.photo}
        name={item.name}
        station={item.station}
        width={kiosk ? 1440 : 800}
        priority
        className={cn("w-full", kiosk ? "aspect-16/11 landscape:row-span-2 landscape:aspect-auto landscape:h-full landscape:min-h-[30rem]" : "aspect-4/3")}
      />
      <div className={cn("flex flex-col", kiosk ? "gap-6 p-10" : "gap-5 p-5")}>
        <div>
          {featuredHeadline ? (
            <div className="mb-2 text-sm font-semibold text-gold">Cocktail of the Month</div>
          ) : item.isStaffPick ? (
            <div className="mb-2 text-sm font-semibold text-gold">Staff pick</div>
          ) : null}
          <div className="flex items-start justify-between gap-4">
            <h2 className={cn("font-semibold tracking-tight", kiosk ? "text-4xl" : "text-2xl")}>{item.name}</h2>
            <div className={cn("tnum shrink-0 font-semibold", kiosk ? "text-3xl" : "text-xl")}>{formatNaira(item.priceKobo)}</div>
          </div>
          <p className={cn("mt-2 text-muted", kiosk ? "text-xl" : "text-base")}>{featuredHeadline ?? item.description}</p>
        </div>

        {item.ingredients && (
          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-subtle">Ingredients</h3>
            <p className={cn("mt-1", kiosk ? "text-lg" : "text-base")}>{item.ingredients}</p>
          </section>
        )}
        {item.story && (
          <section>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-subtle">The story</h3>
            <p className={cn("mt-1 text-muted", kiosk ? "text-lg" : "text-base")}>{item.story}</p>
          </section>
        )}
        {allowNotes && (
          <label className="block">
            <span className="text-sm font-semibold uppercase tracking-wide text-subtle">Note for the {item.station === "bar" ? "bar" : "kitchen"}</span>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={120}
              placeholder="e.g. no ice, extra spicy"
              className="mt-2 h-12 w-full rounded-xl border border-transparent bg-raised px-4 text-base outline-none placeholder:text-subtle focus:border-gold/60"
            />
          </label>
        )}
      </div>

      <div className={cn("sticky bottom-0 flex items-center gap-4 border-t border-line bg-surface/95 backdrop-blur", kiosk ? "px-10 py-6" : "safe-bottom px-5 pt-4")}>
        <Stepper value={qty} onChange={setQty} min={1} size={kiosk ? "lg" : "md"} />
        <Button size={kiosk ? "xl" : "lg"} block onClick={() => onAdd(qty, notes.trim() || undefined)}>
          Add · <span className="tnum">{formatNaira(item.priceKobo * qty)}</span>
        </Button>
      </div>
    </div>
  );
}
