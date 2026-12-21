"use client";

import { Photo } from "@/components/ui/photo";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { Featured } from "@/lib/types";
import { Chevron } from "./ui";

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

/** T-01 home, as the Figma's phone frame: welcome, Cocktail of the Month, then four rows. Call waiter is in the header. */
export function Home({ tableNumber, guestName, featured, onMenu, onBuild, onBook, onVip, onFeatured, onAddFeatured }: Props) {
  const month = new Intl.DateTimeFormat("en-NG", { month: "long", timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <div className="pb-[63px] pl-[26px] pr-[23px] tab:pb-[104px] tab:pl-[64px] tab:pr-[62px]">
      {/* Eyebrow: a short gold rule, then TABLE N. */}
      <div className="mt-[36px] flex items-center gap-[4.5px] tab:mt-[58px] tab:gap-[4px]">
        <span className="h-[1.5px] w-[11.5px] rounded-full bg-gold tab:w-[17px]" />
        <span className="trim font-jakarta text-[10px] font-semibold uppercase text-gold tab:text-[16px]">Table {tableNumber}</span>
      </div>
      <h1 className="trim mt-[17.5px] font-display text-[30px] leading-none text-white tab:mt-[29px] tab:text-[50px]">
        {guestName ? (
          `Welcome back, ${guestName}`
        ) : (
          <>
            Welcome to No. <span className="text-gold">8</span> Reserve
          </>
        )}
      </h1>
      <p className="trim mt-[15.4px] font-jakarta text-[10px] text-white/80 tab:mt-[23px] tab:text-[16px]">Order from your phone. We&apos;ll bring it to your table.</p>

      {featured && (
        <section className="relative mt-[21.5px] h-[286px] overflow-hidden rounded-[15px] tab:mt-[59px] tab:h-[572px] tab:rounded-[30px]">
          <button type="button" onClick={onFeatured} className="absolute inset-0 block" aria-label={`About ${featured.item.name}`}>
            <Photo photo={featured.item.photo} name={featured.item.name} width={800} priority className="h-full w-full" />
          </button>
          <div className="pointer-events-none absolute inset-0 rounded-[15px] border border-gold-line tab:rounded-[30px] bg-[linear-gradient(180deg,rgba(17,14,12,0)_27.53%,#110e0c_99.96%)]" />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start px-[17px] pb-[19px] tab:px-[28px] tab:pb-[35px]">
            <p className="flex items-center font-inter text-[10px] font-semibold text-gold tab:text-[20px]">
              <span className="trim">Cocktail of the Month</span>
              <span className="ml-[6px] mr-[5px] h-[4px] w-[4px] rounded-full bg-gold tab:mx-[10px]" />
              <span className="trim">{month}</span>
            </p>
            <h2 className="trim mt-[14.7px] font-jakarta text-[25px] font-semibold leading-none text-white/80 tab:mt-[25px] tab:text-[40px]">{featured.item.name}</h2>
            <p className="trim mt-[15.4px] max-w-full truncate-trim font-jakarta text-[10px] text-white/80 tab:mt-[17px] tab:text-[20px]">{featured.headline}</p>
            <button
              type="button"
              onClick={onAddFeatured}
              aria-label={`Add ${featured.item.name}`}
              className="pointer-events-auto relative mt-[14.5px] flex h-[28px] min-w-[104px] items-center rounded-[5px] border border-white/22 bg-white/16 pl-[12px] pr-[16px] font-jakarta text-[10px] font-medium text-white/80 backdrop-blur-[1.5px] after:absolute after:-inset-2 active:opacity-75 tab:mt-[25px] tab:h-[46px] tab:min-w-[182px] tab:rounded-[10px] tab:pl-[15px] tab:pr-[16px] tab:text-[20px] tab:after:inset-0"
            >
              <span className="trim">Add</span>
              <span className="ml-[5px] h-[4px] w-[4px] rounded-full bg-white/80 tab:ml-[9px]" />
              <span className="trim ml-[5px] tab:ml-[10px]">{formatNaira(featured.item.priceKobo)}</span>
            </button>
          </div>
        </section>
      )}

      <nav className="mt-[17px] flex flex-col gap-[15px] tab:mt-[40px] tab:gap-[25px]" aria-label="What would you like to do?">
        <HomeRow gold title="Menu" sub="Cocktails, drinks and food" onClick={onMenu} />
        <HomeRow title="Create Your Drink" sub="Pick a base, flavours and extras" onClick={onBuild} />
        <HomeRow soon title="Book The Lounge" sub="For your next celebration" onClick={onBook} />
        <HomeRow soon title="VIP Membership" sub="Levels and benefits" onClick={onVip} />
      </nav>
    </div>
  );
}

/** A home row. `soon` (Figma 20 Dec): greyed, with a "Coming soon" badge; it still opens its page, which says the same. */
function HomeRow({ title, sub, gold, soon, onClick }: { title: string; sub: string; gold?: boolean; soon?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={soon ? `${title}, coming soon` : undefined}
      className={cn(
        "relative h-[70px] w-full rounded-[10px] text-left active:opacity-85 tab:h-[134px] tab:rounded-[20px]",
        gold ? "bg-gold text-black" : soon ? "bg-card text-white/50 ring-1 ring-inset ring-gold-line" : "bg-card text-white ring-1 ring-inset ring-gold",
      )}
    >
      <span className="trim absolute left-[17px] top-[19px] font-inter text-[20px] font-semibold leading-none tab:left-[40px] tab:top-[36px] tab:text-[30px]">{title}</span>
      <span className={cn("trim absolute left-[17px] top-[44px] font-inter text-[10px] tab:left-[40px] tab:top-[83px] tab:text-[20px]", gold ? "text-black/70" : soon ? "text-white/50" : "text-white")}>{sub}</span>
      {soon ? (
        <span className="absolute right-[10px] top-[42px] flex h-[20px] w-[69px] items-center justify-center rounded-[5px] bg-gold-line font-jakarta text-[8px] font-medium text-[#0a0a0a] backdrop-blur-[1.5px] tab:right-[21px] tab:top-[82px] tab:h-[35px] tab:w-[110px] tab:rounded-[10px] tab:text-[12px]">
          <span className="trim">Coming soon</span>
        </span>
      ) : (
        <Chevron tone={gold ? "black" : "white"} className="absolute right-[10px] top-[25px] size-[20px] tab:right-[21px] tab:top-[45px] tab:size-[44px]" />
      )}
    </button>
  );
}
