"use client";

import { useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import type { MenuItem } from "@/lib/types";
import { BottomBar, KioskButton, KioskPage, KioskStepper } from "./chrome";

/** K-03 drink page (v2): a full page with the photo, description, ingredients and story; Add stays at the bottom. */
export function ItemScreen({ item, featuredHeadline, onBack, onAdd }: { item: MenuItem; featuredHeadline?: string; onBack: () => void; onAdd: (qty: number) => void }) {
  const [qty, setQty] = useState(1);
  const eyebrow = featuredHeadline ? "Cocktail of the Month" : item.isStaffPick ? "Staff pick" : null;

  return (
    <KioskPage
      title={item.name}
      onBack={onBack}
      footer={
        item.soldOut !== null ? (
          // I-04: sold out until stock is added.
          <BottomBar lead={<span className="text-[0.95rem] text-[#f28b80]">{item.soldOut} is out tonight</span>}>
            <KioskButton wide disabled>
              Sold out
            </KioskButton>
          </BottomBar>
        ) : (
          <BottomBar lead={<KioskStepper value={qty} onChange={setQty} min={1} big label={`${item.name} quantity`} />}>
            <KioskButton wide onClick={() => onAdd(qty)}>
              Add to order · <span className="tnum">{formatNaira(item.priceKobo * qty)}</span>
            </KioskButton>
          </BottomBar>
        )
      }
    >
      <Photo photo={item.photo} name={item.name} station={item.station} width={1440} priority className="h-[27.2rem] w-full shrink-0 rounded-[1.03rem] tablet-portrait:h-[20.8rem]" />
      <div className="mt-[1.3rem] flex items-end gap-[0.86rem]">
        <div className="flex-1">
          {eyebrow && <div className="text-[0.95rem] font-semibold text-gold">{eyebrow}</div>}
          <p className="mt-[0.26rem] text-[1.16rem] text-[#e8e4da]">{featuredHeadline ?? item.description}</p>
        </div>
        <div className="tnum text-[1.94rem] font-bold">{formatNaira(item.priceKobo)}</div>
      </div>
      {(item.ingredients || item.story) && (
        <div className="mt-[1.3rem] grid grid-cols-2 gap-[1.16rem]">
          {item.ingredients && (
            <div>
              <div className="mb-[0.26rem] text-[0.82rem] font-semibold text-muted">Ingredients</div>
              <p className="text-[1.03rem]">{item.ingredients}</p>
            </div>
          )}
          {item.story && (
            <div>
              <div className="mb-[0.26rem] text-[0.82rem] font-semibold text-muted">The story</div>
              <p className="text-[1.03rem] text-muted">{item.story}</p>
            </div>
          )}
        </div>
      )}
    </KioskPage>
  );
}
