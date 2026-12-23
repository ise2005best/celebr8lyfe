"use client";

import { Pill } from "@/components/ui/pill";
import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { Featured } from "@/lib/types";
import { Btn, Page } from "./ui";

type Props = {
  tableNumber: number;
  guestName: string | null;
  featured: Featured | null;
  onMenu: () => void;
  onBuild: () => void;
  onBook: () => void;
  onVip: () => void;
  onFeatured: () => void;
  onAddFeatured: () => void;
};

/** T-01 home, as the v2 Figma (Home · Phone 402 / Tablet 834): welcome, Cocktail of the Month, then four tiles. */
export function Home({ tableNumber, guestName, featured, onMenu, onBuild, onBook, onVip, onFeatured, onAddFeatured }: Props) {
  const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <Page>
      <p className="text-[12px] font-bold uppercase leading-[17.4px] tracking-[0.12em] text-gold">— Table {tableNumber}</p>
      <h1 className="pt-[8px] font-display text-[36px] leading-[1.05] tracking-[-0.01em] tab:text-[40px]">{guestName ? `Welcome back, ${guestName}` : "Welcome to No. 8 Reserve"}</h1>
      <p className="pt-[6px] text-[14px] leading-[20.3px] text-muted">Order from your phone. We&apos;ll bring it to your table.</p>

      {featured && (
        <section className="relative mt-[20px] h-[330px] overflow-hidden rounded-[22px] tab:h-[380px]">
          <button type="button" onClick={onFeatured} className="absolute inset-0 block" aria-label={`About ${featured.item.name}`}>
            <Photo photo={featured.item.photo} name={featured.item.name} width={800} priority className="h-full w-full" />
          </button>
          <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(10,10,10,0)_30%,rgba(10,10,10,0.94)_100%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start p-[20px]">
            <p className="text-[13px] font-semibold leading-[18.85px] text-gold">Cocktail of the Month · {month}</p>
            <h2 className="pt-[4px] text-[26px] font-semibold leading-[1.45]">{featured.item.name}</h2>
            <p className="line-clamp-2 pt-[4px] text-[14px] leading-[20.3px] text-[#e8e4da]">{featured.headline}</p>
            <div className="flex items-center gap-[14px] pt-[14px]">
              {featured.item.soldOut !== null ? (
                <Pill tone="bad">Sold out</Pill>
              ) : (
                <Btn aria-label={`Add ${featured.item.name}`} onClick={onAddFeatured} className="pointer-events-auto min-h-[44px] px-[26px]">
                  Add
                </Btn>
              )}
              <span className="text-[18px] font-bold leading-[26.1px]">{formatNaira(featured.item.priceKobo)}</span>
            </div>
          </div>
        </section>
      )}

      <nav className="mt-[16px] grid grid-cols-2 gap-[12px]" aria-label="What would you like to do?">
        <Tile tone="gold" title="Menu" sub="Cocktails, drinks and food" onClick={onMenu} />
        <Tile tone="tint" title="Create Your Drink" sub="Pick a base, flavours and extras" onClick={onBuild} />
        <Tile tone="soon" title="Book The Lounge" sub="For your next celebration" onClick={onBook} />
        <Tile tone="soon" title="VIP Membership" sub="Points and levels" onClick={onVip} />
      </nav>
    </Page>
  );
}

/** A home tile. `soon`: greyed, with a Coming soon label; it still opens its page, which says the same. */
function Tile({ title, sub, tone, onClick }: { title: string; sub: string; tone: "gold" | "tint" | "soon"; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={tone === "soon" ? `${title}, coming soon` : undefined}
      className={cn(
        "flex min-h-[108px] flex-col items-start gap-[6px] rounded-[16px] p-[18px] text-left active:opacity-85",
        tone === "gold" ? "justify-between bg-gold text-[#0a0a0a]" : tone === "tint" ? "bg-gold-soft text-fg" : "bg-surface text-faint",
      )}
    >
      <span className="text-[18px] font-bold leading-[26.1px]">{title}</span>
      <span className="text-[13px] leading-[18.85px] opacity-85">{sub}</span>
      {tone === "soon" && <span className="mt-auto flex h-[24px] w-full items-center rounded-full bg-[#1f1d19] px-[10px] text-[12px] font-semibold leading-[17.4px] text-[#b4aea2]">Coming soon</span>}
    </button>
  );
}
