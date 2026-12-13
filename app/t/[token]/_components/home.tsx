"use client";

import { RowButton } from "@/components/ui/button";
import { Photo } from "@/components/ui/photo";
import { Wordmark } from "@/components/ui/wordmark";
import { formatNaira } from "@/lib/money";
import type { Featured } from "@/lib/types";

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
  onHelp: () => void;
  helpPending: boolean;
};

/** T-01 home: Cocktail of the Month, then Menu, Create Your Drink and Book the Lounge. */
export function Home({ tableNumber, guestName, featured, onMenu, onBuild, onBook, onVip, onFeatured, onAddFeatured, onHelp, helpPending }: Props) {
  const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <div className="flex flex-col gap-6 px-5 pb-36 pt-5">
      <header className="flex items-center justify-between">
        <Wordmark onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="text-lg" />
        <span className="tnum rounded-lg bg-raised px-3 py-1.5 text-sm font-medium">Table {tableNumber}</span>
      </header>

      <div>
        <h1 className="text-[1.75rem] font-semibold leading-tight tracking-[-0.02em]">{guestName ? `Hi ${guestName}` : "Welcome to Celebr8Lyfe"}</h1>
        <p className="mt-1 text-muted">Order from your phone. We&apos;ll bring it to your table.</p>
      </div>

      {featured && (
        <section className="relative overflow-hidden rounded-xl">
          <button type="button" onClick={onFeatured} className="block w-full text-left" aria-label={`About ${featured.item.name}`}>
            <Photo photo={featured.item.photo} name={featured.item.name} width={800} priority className="aspect-4/3 w-full" />
            <div className="absolute inset-x-0 bottom-0 h-3/4 bg-linear-to-t from-black via-black/70 to-transparent" />
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-1.5 p-5">
            <span className="text-sm font-medium text-gold">Cocktail of the Month · {month}</span>
            <h2 className="text-2xl font-semibold leading-tight tracking-tight">{featured.item.name}</h2>
            <p className="line-clamp-2 text-sm text-white/75">{featured.headline}</p>
            <button
              type="button"
              onClick={onAddFeatured}
              className="pointer-events-auto mt-2 flex min-h-12 items-center self-start rounded-xl bg-white/15 px-5 text-base font-medium text-white backdrop-blur-md active:opacity-75"
            >
              Add · <span className="tnum ml-1">{formatNaira(featured.item.priceKobo)}</span>
            </button>
          </div>
        </section>
      )}

      <nav className="flex flex-col gap-2.5" aria-label="What would you like to do?">
        <RowButton filled className="min-h-[4.75rem] text-xl" label="Menu" sub="Cocktails, drinks and food" onClick={onMenu} />
        <RowButton className="min-h-[4.75rem] text-xl" label="Create Your Drink" sub="Pick a base, flavours and extras" onClick={onBuild} />
        <RowButton
          className="min-h-[4.75rem] text-xl"
          muted
          label="Book the Lounge"
          trailing={<span className="rounded-lg bg-raised px-2.5 py-1 text-xs font-medium text-subtle">Coming soon</span>}
          onClick={onBook}
        />
      </nav>

      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onHelp}
          disabled={helpPending}
          className="flex min-h-[4.5rem] flex-col items-start justify-center gap-0.5 rounded-xl bg-raised px-4 py-4 text-left active:opacity-75 disabled:opacity-100"
        >
          <span className="font-semibold">{helpPending ? "Waiter is on the way" : "Call table waiter"}</span>
          <span className="text-xs text-muted">{helpPending ? "Your waiter has been told" : "They'll come to your table"}</span>
        </button>
        <button type="button" onClick={onVip} className="flex min-h-[4.5rem] flex-col items-start justify-center gap-0.5 rounded-xl bg-gold-soft px-4 py-4 text-left active:opacity-75">
          <span className="font-semibold text-gold">VIP Membership</span>
          <span className="text-xs text-muted">Points and rewards</span>
        </button>
      </div>
    </div>
  );
}
