"use client";

import { useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import type { MenuItem } from "@/lib/types";
import { Field, Rule, TButton } from "./ui";

type Props = {
  item: MenuItem;
  /** Set for the Cocktail of the Month: replaces "Staff pick" and the description. */
  featuredHeadline?: string;
  onAdd: (quantity: number, notes?: string) => void;
};

/** T-03 item sheet, as the Figma: photo with rounded top, story, a note for the bar, then quantity and Add. */
export function DrinkSheet({ item, featuredHeadline, onAdd }: Props) {
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState("");
  const eyebrow = featuredHeadline ? "Cocktail of the Month" : item.isStaffPick ? "Staff pick" : null;
  const place = item.station === "bar" ? "bar" : "kitchen";

  return (
    <div className="flex flex-col">
      <Photo photo={item.photo} name={item.name} station={item.station} width={800} priority className="h-[246px] w-full rounded-t-[30px] tab:h-[436px]" />

      <div className="flex flex-col items-start pl-[22px] pr-[21px] pt-[17px] tab:pl-[54px] tab:pr-[50px] tab:pt-[37px]">
        {eyebrow && <span className="trim mb-[9.5px] font-inter text-[10px] font-semibold text-gold tab:mb-[20px] tab:text-[20px]">{eyebrow}</span>}
        <h2 className="trim font-jakarta text-[25px] font-semibold leading-none text-white tab:text-[40px]">{item.name}</h2>
        <p className="trim mt-[11.5px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[20px] tab:text-[20px] tab:leading-[25px]">{featuredHeadline ?? item.description}</p>

        {item.ingredients && (
          <>
            <h3 className="trim mt-[20px] font-jakarta text-[10px] font-medium text-white/50 tab:mt-[35px] tab:text-[20px]">Ingredients</h3>
            <p className="trim mt-[8px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[15px] tab:text-[20px] tab:leading-[25px]">{item.ingredients}</p>
          </>
        )}
        {item.story && (
          <>
            <h3 className="trim mt-[20px] font-jakarta text-[10px] font-medium text-white/50 tab:mt-[35px] tab:text-[20px]">The story</h3>
            <p className="trim mt-[8px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[15px] tab:text-[20px] tab:leading-[25px]">{item.story}</p>
          </>
        )}

        <label className="mt-[19px] block w-full tab:mt-[30px]">
          <span className="trim block font-jakarta text-[10px] font-medium text-white/50 tab:text-[20px]">Note for the {place}</span>
          <Field inset={15} tabInset={33} className="mt-[9px] tab:mt-[17px]" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={120} placeholder="e.g. no ice, extra spicy" />
        </label>
      </div>

      <div className="sticky bottom-0 mt-[13px] bg-bg pb-[max(11px,env(safe-area-inset-bottom))] tab:mt-[23.5px] tab:pb-[max(18px,env(safe-area-inset-bottom))]">
        <Rule />
        <div className="flex items-center pl-[16px] pr-[21px] pt-[15.5px] tab:pl-[54px] tab:pr-[50px] tab:pt-[19.5px]">
          <QtyBox label="One less" onClick={() => setQty((q) => Math.max(1, q - 1))} disabled={qty <= 1}>
            -
          </QtyBox>
          <span className="trim w-[34px] text-center font-jakarta text-[10px] text-white tab:w-[48px] tab:text-[20px]" aria-label={`Quantity ${qty}`}>
            {qty}
          </span>
          <QtyBox label="One more" onClick={() => setQty((q) => Math.min(50, q + 1))}>
            +
          </QtyBox>
          <TButton className="ml-[15px] h-[30px] flex-1 tab:ml-[20px] tab:h-[50px]" onClick={() => onAdd(qty, notes.trim() || undefined)}>
            Add <span className="mx-[2px]">•</span> <span>{formatNaira(item.priceKobo * qty)}</span>
          </TButton>
        </div>
      </div>
    </div>
  );
}

/** The 30 px grey square used for − and + in sheets. */
export function QtyBox({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="relative flex size-[30px] shrink-0 items-center justify-center rounded-[5px] bg-field font-jakarta text-[14px] text-white after:absolute after:-inset-[7px] active:opacity-75 disabled:text-white/40 tab:size-[50px] tab:rounded-[10px] tab:text-[20px] tab:after:inset-0"
    >
      <span className="trim">{children}</span>
    </button>
  );
}
