"use client";

import { useEffect, useRef, useState } from "react";
import { Photo } from "@/components/ui/photo";
import { Wordmark } from "@/components/ui/wordmark";
import { BackButton } from "./back-button";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu, MenuItem } from "@/lib/types";

type Group = { id: string; name: string; items: MenuItem[] };

/** Table QR menu: sticky section tabs that follow the scroll, items as rows; tap a row for details, Add for one tap. */
export function MenuView({ menu, onBack, onHome, onOpen, onAdd, onBuild }: { menu: Menu; onBack: () => void; onHome: () => void; onOpen: (item: MenuItem) => void; onAdd: (item: MenuItem) => void; onBuild: () => void }) {
  const groups: Group[] = [
    ...(menu.bestSellers.length ? [{ id: "best", name: "Best sellers", items: menu.bestSellers }] : []),
    ...menu.sections.filter((s) => s.items.length).map((s) => ({ id: s.id, name: s.name, items: s.items })),
  ];
  const [active, setActive] = useState(groups[0]?.id);
  const tabsRef = useRef<HTMLDivElement>(null);
  const clickedAt = useRef(0);

  // Scroll-spy: the section nearest the top of the screen is the active tab.
  useEffect(() => {
    const onScroll = (e: Event) => {
      if (e.timeStamp - clickedAt.current < 700) return;
      const offset = 130;
      let current = groups[0]?.id;
      for (const g of groups) {
        const el = document.getElementById(`sec-${g.id}`);
        if (el && el.getBoundingClientRect().top - offset <= 0) current = g.id;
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
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 118, behavior: "smooth" });
  };

  return (
    <div className="pb-40">
      <div className="sticky top-0 z-30 border-b border-line bg-bg/95 backdrop-blur">
        <div className="flex items-center gap-3.5 px-4 pt-3">
          <BackButton onClick={onBack} />
          <h1 className="font-display text-[2.1rem] leading-none tracking-[-0.01em]">Menu</h1>
          <Wordmark onClick={onHome} className="ml-auto text-base" />
        </div>
        <div ref={tabsRef} className="no-scrollbar flex gap-2 overflow-x-auto px-4 py-3">
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              data-tab={g.id}
              onClick={(e) => jump(g.id, e.timeStamp)}
              className={cn(
                "h-10 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium transition",
                active === g.id ? "bg-gold text-black" : "bg-raised text-muted",
              )}
            >
              {g.name}
            </button>
          ))}
        </div>
      </div>

      <button type="button" onClick={onBuild} className="mx-4 mt-4 flex w-[calc(100%-2rem)] flex-col rounded-xl bg-gold-soft px-4 py-3.5 text-left active:opacity-75">
        <span className="font-semibold text-gold">Create Your Drink</span>
        <span className="text-sm text-muted">Pick a base, flavours and extras</span>
      </button>

      {groups.map((g) => (
        <section key={g.id} id={`sec-${g.id}`} className="px-4 pt-6">
          <h2 className="mb-1 text-xl font-semibold tracking-tight">{g.name}</h2>
          <ul className="divide-y divide-line">
            {g.items.map((item) => (
              <li key={`${g.id}-${item.id}`} className="flex gap-4 py-4">
                <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
                  {item.isStaffPick && <span className="text-xs font-medium text-gold">Staff pick</span>}
                  <h3 className="font-semibold leading-snug">{item.name}</h3>
                  <p className="mt-0.5 line-clamp-2 text-sm text-muted">{item.description}</p>
                  <div className="tnum mt-1.5 font-semibold">{formatNaira(item.priceKobo)}</div>
                </button>
                <div className="relative shrink-0">
                  <button type="button" onClick={() => onOpen(item)} className="block overflow-hidden rounded-xl" aria-label={`About ${item.name}`}>
                    <Photo photo={item.photo} name={item.name} station={item.station} width={240} className="h-[6.5rem] w-[6.5rem]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdd(item)}
                    aria-label={`Add ${item.name}`}
                    className="absolute -bottom-2 left-1/2 h-8 -translate-x-1/2 rounded-md bg-gold px-3 text-xs font-semibold text-black shadow-lg shadow-black/50 before:absolute before:-inset-x-2 before:-inset-y-2 before:content-[''] active:opacity-80"
                  >
                    Add
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
