"use client";

import { Pill } from "@/components/ui/pill";
import { useState, type ReactNode } from "react";
import { Photo } from "@/components/ui/photo";
import type { Cart } from "@/components/ordering/use-cart";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { Menu, MenuItem } from "@/lib/types";
import { CartBar, KioskButton, KioskPage, KioskStepper } from "./chrome";

const BEST = "best";

/**
 * K-02 (v2): a category rail on the left (Create Your Drink first, then Best sellers and the sections), two-column
 * photo cards on the right. An item already in the order shows a stepper instead of Add. The order bar stays at the
 * bottom with Start over and Checkout.
 */
export function MenuScreen({
  menu,
  cart,
  onBack,
  onOpen,
  onAdd,
  onBuild,
  onStartOver,
  onCheckout,
}: {
  menu: Menu;
  cart: Cart;
  onBack: () => void;
  onOpen: (item: MenuItem) => void;
  onAdd: (item: MenuItem) => void;
  onBuild: () => void;
  onStartOver: () => void;
  onCheckout: () => void;
}) {
  const [category, setCategory] = useState(menu.bestSellers.length ? BEST : menu.sections[0]?.id);
  const items = category === BEST ? menu.bestSellers : (menu.sections.find((s) => s.id === category)?.items ?? []);
  const title = category === BEST ? "Best sellers" : menu.sections.find((s) => s.id === category)?.name;
  const lineFor = (item: MenuItem) => cart.lines.find((l) => l.menuItemId === item.id && !l.notes);

  return (
    <KioskPage
      title="Menu"
      onBack={onBack}
      fill
      footer={<CartBar count={cart.count} totalKobo={cart.totalKobo} onStartOver={onStartOver} onCheckout={onCheckout} />}
    >
      <div className="grid min-h-0 flex-1 grid-cols-[12.9rem_1fr] gap-[1.16rem] tablet-portrait:grid-cols-[12.6rem_1fr]">
        {/* With the real menu's 19 sections the rail scrolls on its own; Create Your Drink leads it so it's always in sight. */}
        <nav className="flex min-h-0 flex-col gap-[0.43rem] overflow-y-auto overscroll-contain pb-4 no-scrollbar" aria-label="Menu sections">
          <RailButton tone="gold" onClick={onBuild}>
            Create Your Drink
          </RailButton>
          {menu.bestSellers.length > 0 && (
            <RailButton tone={category === BEST ? "on" : "off"} onClick={() => setCategory(BEST)}>
              Best sellers
            </RailButton>
          )}
          {menu.sections.map((s) => (
            <RailButton key={s.id} tone={category === s.id ? "on" : "off"} onClick={() => setCategory(s.id)}>
              {s.name}
            </RailButton>
          ))}
        </nav>

        <section className="min-h-0 overflow-y-auto overscroll-contain pb-4 no-scrollbar">
          <h2 className="mb-[0.6rem] text-[1.3rem] font-bold">{title}</h2>
          <div className="grid grid-cols-2 gap-[0.6rem] landscape:grid-cols-3">
            {items.map((item) => {
              const line = lineFor(item);
              return (
                <article key={item.id} className="flex flex-col gap-[0.43rem] rounded-[0.86rem] border border-line bg-surface p-[0.6rem]">
                  <button type="button" onClick={() => onOpen(item)} className="block text-left" aria-label={`About ${item.name}`}>
                    <Photo photo={item.photo} name={item.name} station={item.station} width={720} className="h-[11rem] w-full rounded-[0.6rem] tablet-portrait:h-[10.7rem]" />
                  </button>
                  <button type="button" onClick={() => onOpen(item)} className="text-left">
                    {item.isStaffPick && <div className="text-[0.82rem] font-bold text-gold">Staff pick</div>}
                    <h3 className="text-[1.3rem] font-semibold leading-tight">{item.name}</h3>
                  </button>
                  {/* A compact stepper beside the price; in a card too narrow for both it wraps under the price, never out of the card. */}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-[0.43rem]">
                    <span className="tnum text-[1.2rem] font-bold">{formatNaira(item.priceKobo)}</span>
                    {item.soldOut !== null ? (
                      <Pill tone="bad" className="h-[1.7rem] gap-[0.4rem] px-[0.75rem] text-[0.85rem]">
                        Sold out
                      </Pill>
                    ) : line ? (
                      <KioskStepper compact value={line.quantity} onChange={(q) => cart.setQuantity(line.key, q)} label={`${item.name} quantity`} />
                    ) : (
                      <KioskButton variant="tint" aria-label={`Add ${item.name}`} onClick={() => onAdd(item)}>
                        Add
                      </KioskButton>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
    </KioskPage>
  );
}

function RailButton({ tone, onClick, children }: { tone: "gold" | "on" | "off"; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={tone === "on" || undefined}
      className={cn(
        "flex min-h-[3.62rem] shrink-0 items-center rounded-[0.69rem] px-[1.03rem] py-2 text-left text-[1.03rem] font-semibold leading-tight transition-opacity active:opacity-75",
        tone === "gold" && "bg-gold text-black",
        tone === "on" && "bg-gold-soft text-gold",
        tone === "off" && "bg-surface text-[#e8e4da]",
      )}
    >
      {children}
    </button>
  );
}
