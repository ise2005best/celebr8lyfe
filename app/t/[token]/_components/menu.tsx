"use client";

import { useEffect, useRef, useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu, MenuItem } from "@/lib/types";
import { TButton, TitleRow } from "./ui";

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

// Height of the sticky chip strip (66 px on a phone, 100 on a tablet), read from the page when it's there.
const stripHeight = () => document.getElementById("menu-chips")?.offsetHeight ?? 66;

/** T-03 menu, as the Figma: back + serif title + Create Your Drink, chips that follow the scroll, rows with a photo. */
export function MenuView({ menu, onBack, onOpen, onBuild, quantityOf, onSetQuantity }: Props) {
  const groups: Group[] = [
    ...(menu.bestSellers.length ? [{ id: "best", chip: "Best sellers", title: "Best Sellers", items: menu.bestSellers }] : []),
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
    <div className="pb-[140px] tab:pb-[220px]">
      <div className="pt-[30px] tab:pt-[55px]">
        <TitleRow
          title="Menu"
          onBack={onBack}
          action={
            <TButton onClick={onBuild} className="h-[28px] w-[111px] tab:h-[46px] tab:w-[191px]">
              Create Your Drink
            </TButton>
          }
        />
      </div>

      <div id="menu-chips" className="sticky top-0 z-30 bg-bg pt-[23px] tab:pt-[36px]">
        <div ref={tabsRef} className="no-scrollbar flex gap-[8px] overflow-x-auto px-[22px] tab:gap-[28px] tab:px-[54px]">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              data-tab={g.id}
              aria-pressed={active === g.id}
              onClick={(e) => jump(g.id, e.timeStamp)}
              className={cn(
                "flex h-[28px] shrink-0 items-center whitespace-nowrap rounded-[5px] px-[11px] font-jakarta text-[10px] font-medium tab:h-[46px] tab:rounded-[10px] tab:px-[14px] tab:text-[20px]",
                active === g.id ? "bg-gold text-[#0a0a0a]" : "bg-card text-white/80 ring-1 ring-inset ring-gold-line",
              )}
            >
              <span className="trim">{g.chip}</span>
            </button>
          ))}
        </div>
        <div className="ml-[22px] mr-[21px] mt-[13.5px] h-px bg-white/20 tab:ml-[54px] tab:mr-[50px] tab:mt-[17px]" />
      </div>

      {groups.map((g) => (
        <section key={g.id} id={`sec-${g.id}`} className="pl-[22px] pr-[21px] pt-[23.5px] tab:pl-[54px] tab:pr-[50px] tab:pt-[61px]">
          <h2 className="trim font-jakarta text-[20px] font-semibold leading-none text-white tab:text-[30px]">{g.title}</h2>
          <ul className="mt-[24px] tab:mt-[25px]">
            {g.items.map((item, i) => (
              <ItemRow key={`${g.id}-${item.id}`} item={item} first={i === 0} quantity={quantityOf(item)} onOpen={() => onOpen(item)} onSet={(q) => onSetQuantity(item, q)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function ItemRow({ item, first, quantity, onOpen, onSet }: { item: MenuItem; first: boolean; quantity: number; onOpen: () => void; onSet: (q: number) => void }) {
  return (
    <li className={cn("flex items-start justify-between pb-[25px] tab:pb-[46px]", !first && "border-t border-white/20 pt-[25px] tab:pt-[28px]")}>
      {/* Both columns are 103 px: the photo plus the Add button that hangs 8 px below it. The text is centred on that. */}
      <div className="flex h-[103px] w-[245px] min-w-0 items-center tab:h-[206px] tab:w-[500px]">
        <button type="button" onClick={onOpen} className="flex w-full min-w-0 flex-col items-start text-left">
          {item.isStaffPick && <span className="trim mb-[15px] font-inter text-[10px] font-medium text-gold tab:mb-[20px] tab:text-[20px]">Staff pick</span>}
          <h3 className="trim font-jakarta text-[20px] font-semibold leading-[1.2] text-white/80 tab:text-[30px]">{item.name}</h3>
          {/* At most two lines: clipped (not line-clamp, which would undo the trim), leaving room for descenders. */}
          <p className="trim mt-[15px] max-h-[21.5px] w-[188px] max-w-full font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[20px] tab:max-h-[40px] tab:w-[456px] tab:text-[20px] tab:leading-[25px] [overflow-clip-margin:3px] [overflow:clip]">{item.description}</p>
          <span className="trim mt-[20px] font-jakarta text-[12px] font-medium text-white tab:mt-[30px] tab:text-[30px]">{formatNaira(item.priceKobo)}</span>
        </button>
      </div>
      <div className="relative h-[103px] w-[95px] shrink-0 tab:mr-[17px] tab:h-[206px] tab:w-[190px]">
        <button type="button" onClick={onOpen} className="block overflow-hidden rounded-[5px] tab:rounded-[10px]" aria-label={`About ${item.name}`}>
          <Photo photo={item.photo} name={item.name} station={item.station} width={240} className="size-[95px] tab:size-[190px]" />
        </button>
        <div className="absolute left-1/2 top-[87px] h-[16px] w-[49.5px] -translate-x-1/2 tab:top-[174px] tab:h-[32px] tab:w-[99px]">
          {quantity === 0 ? (
            <button
              type="button"
              onClick={() => onSet(1)}
              aria-label={`Add ${item.name}`}
              className="relative flex h-full w-full items-center justify-center rounded-[2px] bg-gold font-jakarta text-[10px] font-medium text-[#0a0a0a] after:absolute after:-inset-x-3 after:-inset-y-3.5 active:opacity-80 tab:rounded-[4px] tab:text-[20px] tab:after:-inset-y-1.5"
            >
              <span className="trim">Add</span>
            </button>
          ) : (
            <div className="flex h-full w-full items-center justify-between rounded-[2px] bg-card font-jakarta text-white/80 ring-1 ring-inset ring-gold-line tab:rounded-[4px]">
              <button type="button" onClick={() => onSet(quantity - 1)} aria-label={`One less ${item.name}`} className="relative h-full w-[16px] text-[10px] after:absolute after:-inset-x-2 after:-inset-y-3.5 tab:w-[32px] tab:text-[20px] tab:after:-inset-y-1.5">
                <span className="trim">-</span>
              </button>
              <span className="trim text-[8px] tab:text-[16px]" aria-label={`${quantity} in your order`}>
                {quantity}
              </span>
              <button type="button" onClick={() => onSet(quantity + 1)} aria-label={`One more ${item.name}`} className="relative h-full w-[16px] text-[10px] after:absolute after:-inset-x-2 after:-inset-y-3.5 tab:w-[32px] tab:text-[20px] tab:after:-inset-y-1.5">
                <span className="trim">+</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
