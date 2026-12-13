"use client";

import { RowButton } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { formatNaira } from "@/lib/money";
import type { Featured } from "@/lib/types";

type Props = {
  featured: Featured | null;
  onOrder: () => void;
  onBuild: () => void;
  onVip: () => void;
  onSoon: (what: "experience" | "store") => void;
  onFeatured: () => void;
  onAddFeatured: () => void;
};

/** K-01: opens straight to this. No attract screen. Cocktail of the Month, then the four options as a vertical list. */
export function HomeScreen({ featured, onOrder, onBuild, onVip, onSoon, onFeatured, onAddFeatured }: Props) {
  const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());
  const row = "flex-1 min-h-[5.5rem] text-[1.6rem]";

  return (
    <div className="flex h-full min-h-0 flex-col gap-7 px-10 pb-10 pt-10 landscape:grid landscape:grid-cols-[1.2fr_1fr] landscape:gap-10">
      <div className="flex min-h-0 flex-col gap-7">
      <div className="flex items-center justify-between">
        <span className="text-xl font-bold tracking-tight">
          Celebr8<span className="text-gold">Lyfe</span>
        </span>
        <button type="button" onClick={onVip} className="flex h-14 items-center rounded-xl bg-gold-soft px-6 text-base font-medium text-gold active:opacity-75">
          VIP Membership
        </button>
      </div>

      <div>
        <h1 className="text-[3rem] font-semibold leading-[1.05] tracking-[-0.03em]">Welcome to Celebr8Lyfe</h1>
        <p className="mt-2 text-xl text-muted">Order here, pay on your phone, and we&apos;ll have it ready.</p>
      </div>

      {featured && (
        <section className="relative shrink-0 overflow-hidden rounded-xl landscape:min-h-0 landscape:flex-1">
          <button type="button" onClick={onFeatured} className="block h-full w-full text-left" aria-label={`About ${featured.item.name}`}>
            <Photo photo={featured.item.photo} name={featured.item.name} width={1440} priority className="aspect-16/10 w-full tablet-portrait:aspect-[2/1] landscape:aspect-auto landscape:h-full" />
            <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-black via-black/70 to-transparent" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-2.5 p-8">
            <span className="text-base font-medium text-gold">Cocktail of the Month · {month}</span>
            <h2 className="text-[2.5rem] font-semibold leading-none tracking-[-0.02em]">{featured.item.name}</h2>
            <p className="max-w-[32rem] text-lg text-white/75">{featured.headline}</p>
            <div className="pointer-events-auto mt-3 flex items-center gap-3">
              <button
                type="button"
                onClick={onAddFeatured}
                className="flex min-h-14 items-center gap-2 rounded-xl bg-white/15 px-6 text-lg font-medium text-white backdrop-blur-md active:opacity-75"
              >
                Add to order · <span className="tnum">{formatNaira(featured.item.priceKobo)}</span>
              </button>
              <button type="button" onClick={onFeatured} className="min-h-14 px-4 text-lg font-medium text-white/70 active:opacity-70">
                Details
              </button>
            </div>
          </div>
        </section>
      )}
      </div>

      <nav className="flex min-h-0 flex-1 flex-col gap-3" aria-label="What would you like to do?">
        <RowButton filled className={row} label="Order Now" sub="Cocktails, drinks and food" onClick={onOrder} />
        <RowButton className={row} label="Create Your Drink" sub="Pick a base, flavours and extras" onClick={onBuild} />
        <RowButton
          className={row}
          muted
          label="Book an Experience"
          trailing={<Soon />}
          onClick={() => onSoon("experience")}
        />
        <RowButton className={row} muted label="Store Services" trailing={<Soon />} onClick={() => onSoon("store")} />
      </nav>
    </div>
  );
}

function Soon() {
  return <span className="rounded-lg bg-raised px-3 py-1.5 text-sm font-medium text-subtle">Coming soon</span>;
}
