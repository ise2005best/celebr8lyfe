"use client";

import { useState } from "react";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu, MenuItem } from "@/lib/types";

const BEST = "best";

/** K-02: best sellers first, then the full menu by section. Categories switch in place, like a self-order kiosk. */
export function MenuScreen({
  menu,
  initialCategory,
  onOpen,
  onAdd,
  onBuild,
}: {
  menu: Menu;
  initialCategory?: string;
  onOpen: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onBuild: () => void;
}) {
  const [category, setCategory] = useState(initialCategory ?? (menu.bestSellers.length ? BEST : menu.sections[0]?.id));
  const items = category === BEST ? menu.bestSellers : (menu.sections.find((s) => s.id === category)?.items ?? []);
  const title = category === BEST ? "Best sellers" : menu.sections.find((s) => s.id === category)?.name;

  return (
    <div className="flex min-h-full">
      {/* With the real menu's 19 sections the rail scrolls: Create Your Drink leads it so it's always in sight, and the
          bottom padding lets the last sections scroll clear of the Review order bar. */}
      <nav className="sticky top-0 flex h-[calc(100dvh-6rem)] w-[13rem] shrink-0 flex-col gap-1.5 overflow-y-auto border-r border-line px-3 pb-44 pt-5 no-scrollbar">
        <button
          type="button"
          onClick={onBuild}
          className="mb-3 flex min-h-[4.5rem] shrink-0 flex-col justify-center rounded-xl bg-gold-soft px-4 text-left active:opacity-75"
        >
          <span className="text-base font-semibold leading-tight text-gold">Create Your Drink</span>
          <span className="mt-0.5 text-sm text-muted">Build your own</span>
        </button>
        {menu.bestSellers.length > 0 && <RailButton active={category === BEST} onClick={() => setCategory(BEST)} label="Best sellers" />}
        {menu.sections.map((s) => (
          <RailButton key={s.id} active={category === s.id} onClick={() => setCategory(s.id)} label={s.name} />
        ))}
      </nav>

      <section className="min-w-0 flex-1 px-7 pb-44 pt-6">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">{title}</h2>
        <div className="grid grid-cols-2 gap-x-5 gap-y-8 tablet-portrait:grid-cols-3 landscape:grid-cols-3 landscape:min-[1600px]:grid-cols-4">
          {items.map((item) => (
            <article key={item.id} className="flex flex-col">
              <button type="button" onClick={() => onOpen(item)} className="group relative overflow-hidden rounded-xl text-left active:scale-[0.99]">
                <Photo photo={item.photo} name={item.name} station={item.station} width={720} className="aspect-square w-full transition group-active:brightness-90" />
                {item.isStaffPick && <span className="absolute left-3 top-3 rounded-lg bg-black/75 px-2.5 py-1 text-sm font-medium text-gold backdrop-blur">Staff pick</span>}
              </button>
              <div className="mt-3 flex items-start gap-3 tablet-portrait:flex-col tablet-portrait:items-stretch">
                <button type="button" onClick={() => onOpen(item)} className="min-w-0 flex-1 text-left">
                  <h3 className="text-xl font-semibold leading-tight tracking-tight">{item.name}</h3>
                  <p className="mt-1 line-clamp-2 text-base text-muted">{item.description}</p>
                  <div className="tnum mt-2 text-xl font-semibold">{formatNaira(item.priceKobo)}</div>
                </button>
                <button
                  type="button"
                  onClick={() => onAdd(item)}
                  aria-label={`Add ${item.name}`}
                  className="flex h-14 shrink-0 items-center justify-center rounded-xl bg-gold-soft px-5 text-lg font-semibold text-gold transition active:opacity-75 tablet-portrait:w-full"
                >
                  Add
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function RailButton({ active, label, onClick }: { active: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active}
      className={cn(
        "flex min-h-[4rem] items-center rounded-xl px-4 text-left text-lg font-medium leading-tight transition",
        active ? "bg-gold text-black" : "text-muted active:bg-raised",
      )}
    >
      {label}
    </button>
  );
}
