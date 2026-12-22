"use client";

import { Pill } from "@/components/ui/pill";
import type { ReactNode } from "react";
import { IconChevron, IconPlus } from "@/components/ui/icons";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { Featured, MenuItem } from "@/lib/types";
import { KioskButton, KioskPill } from "./chrome";

type Props = {
  featured: Featured | null;
  bestSellers: MenuItem[];
  onOrder: () => void;
  onBuild: () => void;
  onVip: () => void;
  onExperience: () => void;
  onOpen: (item: MenuItem, featured?: string) => void;
  onAdd: (item: MenuItem) => void;
};

/**
 * K-01 (v2, 22 Dec): opens straight to this, no attract screen. Cocktail of the Month, then the four options at the
 * bottom within reach (Book an Experience and VIP Membership say Coming soon), then tonight's best sellers.
 */
export function HomeScreen({ featured, bestSellers, onOrder, onBuild, onVip, onExperience, onOpen, onAdd }: Props) {
  const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <div id="kiosk-scroll" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-[2.07rem] pb-[1.4rem] pt-[1.8rem] no-scrollbar landscape:grid landscape:grid-cols-[1.1fr_1fr] landscape:content-start landscape:gap-x-8">
      <div className="landscape:col-start-1">
        <h1 className="font-display text-[3.36rem] leading-none tracking-[-0.01em]">Welcome to No. 8 Reserve</h1>
        <p className="mt-[0.65rem] text-[1.08rem] text-muted">Order and pay here, then collect at the bar.</p>
      </div>

      {featured && (
        <section className="my-[1.42rem] grid h-[19.4rem] shrink-0 grid-cols-[1fr_44%] overflow-hidden rounded-[1.03rem] bg-raised tablet-portrait:h-[20rem] landscape:col-start-1">
          {/* Text on the card's own surface, the photo whole beside it (not cropped behind the words). */}
          <div className="flex min-w-0 flex-col justify-center p-[1.68rem]">
            <div className="text-[0.95rem] font-semibold text-gold">Cocktail of the Month · {month}</div>
            <h2 className="my-[0.26rem] text-[2.2rem] font-semibold leading-tight">{featured.item.name}</h2>
            <p className="line-clamp-3 text-[0.95rem] text-[#e8e4da]">{featured.headline}</p>
            <div className="mt-[1.03rem] flex items-center gap-[0.69rem]">
              {featured.item.soldOut !== null ? (
                <Pill tone="bad" className="h-[1.7rem] gap-[0.4rem] px-[0.75rem] text-[0.85rem]">
                  Sold out
                </Pill>
              ) : (
                <KioskButton aria-label={`Add ${featured.item.name}`} onClick={() => onAdd(featured.item)}>
                  Add
                </KioskButton>
              )}
              <span className="tnum text-[1.42rem] font-bold">{formatNaira(featured.item.priceKobo)}</span>
            </div>
          </div>
          <button type="button" onClick={() => onOpen(featured.item, featured.headline)} className="relative h-full min-w-0" aria-label={`About ${featured.item.name}`}>
            <Photo photo={featured.item.photo} name={featured.item.name} width={960} priority className="h-full w-full" />
          </button>
        </section>
      )}

      <div className="mt-auto flex flex-col landscape:col-start-2 landscape:row-span-3 landscape:row-start-1 landscape:mt-0">
        <nav className="flex flex-col gap-[0.78rem]" aria-label="What would you like to do?">
          <HomeRow tone="gold" label="Order Now" sub="Cocktails, drinks and food" onClick={onOrder} trailing={<IconChevron className="size-[1.4rem]" />} />
          <HomeRow tone="tint" label="Create Your Drink" sub="Pick a base, flavours and extras" onClick={onBuild} trailing={<IconChevron className="size-[1.4rem]" />} />
          <HomeRow tone="soon" label="Book an Experience" sub="Private events" onClick={onExperience} trailing={<KioskPill>Coming soon</KioskPill>} />
          <HomeRow tone="soon" label="VIP Membership" sub="Points and levels" onClick={onVip} trailing={<KioskPill>Coming soon</KioskPill>} />
        </nav>

        {bestSellers.length > 0 && (
          <section className="tablet-portrait:hidden">
            <h2 className="mb-[0.78rem] mt-[1.68rem] text-[1.3rem] font-bold">Tonight&apos;s best sellers</h2>
            <div className="grid grid-cols-3 gap-[0.6rem]">
              {bestSellers.slice(0, 3).map((item) => (
                <div key={item.id} className="rounded-[0.86rem] border border-line bg-surface p-[0.52rem]">
                  <button type="button" onClick={() => onOpen(item)} className="block w-full" aria-label={`About ${item.name}`}>
                    <Photo photo={item.photo} name={item.name} station={item.station} width={480} className="h-[7.1rem] w-full rounded-[0.6rem]" />
                  </button>
                  <div className="mt-[0.43rem] flex items-center justify-between gap-[0.35rem]">
                    <button type="button" onClick={() => onOpen(item)} className="min-w-0 text-left">
                      <div className="truncate text-[0.95rem] font-semibold">{item.name}</div>
                      <div className="tnum text-[0.9rem] text-muted">{formatNaira(item.priceKobo)}</div>
                    </button>
                    {item.soldOut !== null ? (
                      <Pill tone="bad" className="h-[1.7rem] gap-[0.4rem] px-[0.75rem] text-[0.85rem]">
                        Sold out
                      </Pill>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAdd(item)}
                        aria-label={`Add ${item.name}`}
                        className="flex size-[3.1rem] shrink-0 items-center justify-center rounded-[0.52rem] bg-gold text-black active:opacity-75"
                      >
                        <IconPlus className="size-[1.2rem]" strokeWidth={2.2} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function HomeRow({ tone, label, sub, trailing, onClick }: { tone: "gold" | "tint" | "soon"; label: string; sub: string; trailing: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex min-h-[5.95rem] w-full items-center gap-[0.69rem] rounded-[0.86rem] px-[1.68rem] text-left transition-opacity active:opacity-75 tablet-portrait:min-h-[5.26rem]",
        tone === "gold" && "bg-gold text-black",
        tone === "tint" && "bg-gold-soft text-fg",
        tone === "soon" && "bg-surface text-faint",
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[1.55rem] font-bold leading-tight">{label}</span>
        <span className="block text-[0.9rem] opacity-80">{sub}</span>
      </span>
      {trailing}
    </button>
  );
}
