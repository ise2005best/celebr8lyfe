"use client";

import { useEffect, useRef, useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Pill } from "@/components/ui/pill";
import type { Menu, MenuItem } from "@/lib/types";
import { IconBack, IconMinus, IconPlus } from "@/components/ui/icons";

type Group = { id: string; chip: string; title: string; items: MenuItem[] };

type Props = {
  menu: Menu;
  onBack: () => void;
  onOpen: (item: MenuItem) => void;
  onBuild: () => void;
  /** How many of this item are in the cart (plain, without a note). */
  quantityOf: (item: MenuItem) => number;
  onSetQuantity: (item: MenuItem, quantity: number) => void;
};

// Height of the sticky chip strip (56 px: 20 above the 36 px chips), read from the page when it's there.
const stripHeight = () => document.getElementById("menu-chips")?.offsetHeight ?? 56;

/**
 * T-03 menu, as the v2 Figma (Menu · Phone 402 / Tablet 834, 22 Dec): back + serif title + Create Your Drink, a line on
 * where things are made, chips that follow the scroll, then rows with the text left and the photo with Add (or − 1 +)
 * right. On a tablet the page is a centred 640 px column.
 */
export function MenuView({ menu, onBack, onOpen, onBuild, quantityOf, onSetQuantity }: Props) {
  const groups: Group[] = [
    ...(menu.bestSellers.length ? [{ id: "best", chip: "Best sellers", title: "Best sellers", items: menu.bestSellers }] : []),
    ...menu.sections.filter((s) => s.items.length).map((s) => ({ id: s.id, chip: s.name, title: s.name, items: s.items })),
  ];
  const [active, setActive] = useState(groups[0]?.id);
  const tabsRef = useRef<HTMLDivElement>(null);
  const clickedAt = useRef(0);

  // Scroll-spy: the section nearest the top of the screen is the active chip.
  useEffect(() => {
    const onScroll = (e: Event) => {
      if (e.timeStamp - clickedAt.current < 700) return;
      let current = groups[0]?.id;
      for (const g of groups) {
        const el = document.getElementById(`sec-${g.id}`);
        if (el && el.getBoundingClientRect().top - stripHeight() - 4 <= 0) current = g.id;
      }
      setActive(current);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }); // re-binds with the latest groups; cheap

  useEffect(() => {
    tabsRef.current?.querySelector<HTMLElement>(`[data-tab="${active}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [active]);

  const jump = (id: string, at: number) => {
    clickedAt.current = at;
    setActive(id);
    const el = document.getElementById(`sec-${id}`);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - stripHeight(), behavior: "smooth" });
  };

  return (
    <div data-v2 className="px-[16px] pb-[110px] pt-[20px] font-jakarta text-fg tab:mx-auto tab:max-w-[640px] tab:px-[28px] tab:pb-[130px] tab:pt-[32px]">
      <div className="flex items-center gap-[12px]">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex size-[40px] shrink-0 items-center justify-center rounded-[12px] bg-overlay text-[#e8e4da] active:opacity-75"
        >
          <IconBack className="size-[20px]" />
        </button>
        <h1 className="font-display text-[32px] leading-[1.05] tracking-[-0.01em] tab:text-[40px]">Menu</h1>
        <button
          type="button"
          onClick={onBuild}
          className="ml-auto flex h-[40px] shrink-0 items-center rounded-[12px] bg-gold-soft px-[18px] text-[14px] font-semibold text-gold active:opacity-75"
        >
          Create Your Drink
        </button>
      </div>
      <p className="pt-[6px] text-[14px] leading-[20.3px] text-muted">Drinks are with the bar, food with the kitchen.</p>

      <div id="menu-chips" className="sticky top-0 z-30 -mx-[16px] bg-bg px-[16px] pt-[20px] tab:-mx-[28px] tab:px-[28px]">
        <div ref={tabsRef} className="no-scrollbar flex gap-[8px] overflow-x-auto">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              data-tab={g.id}
              aria-pressed={active === g.id}
              onClick={(e) => jump(g.id, e.timeStamp)}
              className={cn(
                "flex h-[36px] shrink-0 items-center whitespace-nowrap rounded-[12px] px-[14px] text-[14px] leading-[20.3px]",
                active === g.id ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]",
              )}
            >
              {g.chip}
            </button>
          ))}
        </div>
      </div>

      {groups.map((g) => (
        <section key={g.id} id={`sec-${g.id}`}>
          <h2 className="pt-[18px] text-[20px] font-bold leading-[29px]">{g.title}</h2>
          <ul>
            {g.items.map((item) => (
              <ItemRow key={`${g.id}-${item.id}`} item={item} quantity={quantityOf(item)} onOpen={() => onOpen(item)} onSet={(q) => onSetQuantity(item, q)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ItemRow({ item, quantity, onOpen, onSet }: { item: MenuItem; quantity: number; onOpen: () => void; onSet: (q: number) => void }) {
  // The Figma's controls are 36–38 px; ::after takes each tap area to at least 40 px.
  const step = "relative flex size-[36px] items-center justify-center rounded-[12px] bg-overlay text-fg after:absolute after:-inset-[2px] active:opacity-75";
  // I-04, v2 Figma: a sold-out row fades its text and photo, says what ran out, and shows Sold out in place of Add.
  const out = item.soldOut !== null;
  return (
    <li className="flex items-center gap-[14px] border-b border-line py-[16px]">
      <button type="button" onClick={onOpen} className={cn("flex min-w-0 flex-1 flex-col items-start text-left", out && "[&>:not([data-out])]:opacity-50")}>
        {item.isStaffPick && <span className="text-[12px] font-bold leading-[17.4px] text-gold">Staff pick</span>}
        <h3 className="text-[18px] font-semibold leading-[26.1px]">{item.name}</h3>
        {item.description && <p className="line-clamp-2 pt-[4px] text-[14px] leading-[20.3px] text-muted">{item.description}</p>}
        <span className="pt-[8px] text-[18px] font-semibold leading-[26.1px]">{formatNaira(item.priceKobo)}</span>
        {out && (
          <span data-out className="pt-[4px] text-[12px] leading-[17.4px] text-[#f28b80]">
            {item.soldOut} is out tonight
          </span>
        )}
      </button>
      <div className="flex shrink-0 flex-col items-center gap-[8px]">
        <button type="button" onClick={onOpen} className={cn("block overflow-hidden rounded-[14px]", out && "opacity-50")} aria-label={`About ${item.name}`}>
          <Photo photo={item.photo} name={item.name} station={item.station} width={240} className="size-[96px] tab:size-[112px]" />
        </button>
        {out ? (
          <Pill tone="bad">Sold out</Pill>
        ) : quantity === 0 ? (
          <button
            type="button"
            onClick={() => onSet(1)}
            aria-label={`Add ${item.name}`}
            className="relative flex h-[38px] items-center justify-center rounded-[12px] bg-gold-soft px-[20px] text-[14px] font-semibold text-gold after:absolute after:-inset-y-[1px] after:inset-x-0 active:opacity-75"
          >
            Add
          </button>
        ) : (
          <div className="flex items-center gap-[4px]">
            <button type="button" onClick={() => onSet(quantity - 1)} aria-label={`One less ${item.name}`} className={step}>
              <IconMinus className="size-[20px]" />
            </button>
            <span className="w-[24px] text-center text-[14px] font-bold leading-[20.3px]" aria-label={`${quantity} in your order`}>
              {quantity}
            </span>
            <button type="button" onClick={() => onSet(quantity + 1)} aria-label={`One more ${item.name}`} className={step}>
              <IconPlus className="size-[20px]" />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
