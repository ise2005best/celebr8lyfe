"use client";

import { useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import type { MenuItem } from "@/lib/types";
import { BackButton, Btn, Field, Label, Page, Stepper } from "./ui";

type Props = {
  item: MenuItem;
  /** Set for the Cocktail of the Month: replaces "Staff pick" and the description. */
  featuredHeadline?: string;
  onBack: () => void;
  onAdd: (quantity: number, notes?: string) => void;
};

/**
 * T-03 drink details, as the v2 Figma (Drink details · Phone 402 / Tablet 834): back, the photo, the serif name, price,
 * ingredients as chips, the story, a note for the bar or kitchen, then quantity and "Add · ₦X".
 */
export function DrinkPage({ item, featuredHeadline, onBack, onAdd }: Props) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const eyebrow = featuredHeadline ? "Cocktail of the Month" : item.isStaffPick ? "Staff pick" : null;
  const place = item.station === "bar" ? "bar" : "kitchen";
  const ingredients = item.ingredients
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Page>
      <BackButton onClick={onBack} label="Back to menu" />
      <Photo photo={item.photo} name={item.name} station={item.station} width={800} priority className="mt-[14px] h-[320px] w-full rounded-[20px] tab:h-[400px]" />

      {eyebrow && <p className="pt-[18px] text-[13px] font-semibold leading-[18.85px] text-gold">{eyebrow}</p>}
      <h1 className={eyebrow ? "pt-[4px]" : "pt-[18px]"}>
        <span className="font-display text-[32px] leading-[1.05] tracking-[-0.01em] tab:text-[40px]">{item.name}</span>
      </h1>
      {(featuredHeadline ?? item.description) && <p className="pt-[8px] text-[14px] leading-[20.3px] text-[#e8e4da]">{featuredHeadline ?? item.description}</p>}
      <p className="pt-[12px] text-[24px] font-bold leading-[34.8px]">{formatNaira(item.priceKobo)}</p>

      {ingredients.length > 0 && (
        <>
          <Label className="pt-[16px]">Ingredients</Label>
          <ul className="flex flex-wrap gap-[8px] pt-[6px]" aria-label="Ingredients">
            {ingredients.map((name) => (
              <li key={name} className="flex h-[32px] items-center rounded-[12px] bg-[#1f1d19] px-[14px] text-[13px] font-medium leading-[18.85px] text-[#e8e4da]">
                {name}
              </li>
            ))}
          </ul>
        </>
      )}
      {item.story && (
        <>
          <Label className="pt-[16px]">The story</Label>
          <p className="pt-[6px] text-[14px] leading-[20.3px] text-muted">{item.story}</p>
        </>
      )}

      <label className="block pt-[16px]">
        <Label>Note for the {place}</Label>
        <Field className="mt-[6px]" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={120} placeholder="e.g. no ice, extra spicy" />
      </label>

      {item.soldOut !== null ? (
        // I-04: sold out until stock is added.
        <div className="pt-[16px]">
          <p className="pb-[8px] text-[12px] leading-[17.4px] text-[#f28b80]">{item.soldOut} is out tonight</p>
          <Btn className="w-full" disabled>
            Sold out
          </Btn>
        </div>
      ) : (
        <div className="flex items-center gap-[10px] pt-[16px]">
          <Stepper size={48} value={qty} onChange={setQty} min={1} lessLabel="One less" moreLabel="One more" valueLabel={`Quantity ${qty}`} />
          <Btn className="flex-1" onClick={() => onAdd(qty, notes.trim() || undefined)}>
            Add · {formatNaira(item.priceKobo * qty)}
          </Btn>
        </div>
      )}
    </Page>
  );
}
