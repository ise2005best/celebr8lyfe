import type { Metadata } from "next";
import { Suspense } from "react";
import { getMenu } from "@/lib/data/menu";
import { getGuestTab, getTableByToken } from "@/lib/data/table";
import { getGuestSession } from "@/lib/session";
import { TableApp } from "./_components/table-app";
import { Wordmark } from "@/components/ui/wordmark";

export const metadata: Metadata = { title: "Order at your table" };

/** T-01: scanning a table's QR opens this page. No app download, no account. */
export default function TablePage({ params }: PageProps<"/t/[token]">) {
  return (
    <div data-screen="phone" className="mx-auto min-h-dvh w-full max-w-[30rem] bg-bg tab:max-w-[834px]">
      <Suspense fallback={<Splash />}>
        <TableLoader params={params} />
      </Suspense>
    </div>
  );
}

async function TableLoader({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const table = await getTableByToken(token);
  if (!table) return <NotActive />;

  const [menu, session] = await Promise.all([getMenu(), getGuestSession()]);
  const tab = session ? await getGuestTab(table, session.guestId) : null;
  return <TableApp token={token} table={table} menu={menu} tab={tab} />;
}

function Splash() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4">
      <Wordmark className="text-[44px]" />
      <div className="h-1 w-20 overflow-hidden rounded-full bg-raised">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-gold" />
      </div>
    </div>
  );
}

/** T-01, as the Figma (20 Dec): a code that matches no table. The header has the logo only. */
function NotActive() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="relative h-[69px] shrink-0 tab:h-[107px]">
        <Wordmark className="absolute left-[15px] top-[11px] text-[25px] tab:left-[40px] tab:top-[16px] tab:text-[40px]" />
        <div className="absolute inset-x-[7px] top-[68px] h-px bg-white tab:inset-x-[22px] tab:top-[106px]" />
      </header>
      <div className="flex flex-col items-center px-[22px] pt-[244px] text-center tab:px-[40px] tab:pt-[453px]">
        <h1 className="trim font-display text-[30px] leading-none text-white tab:text-[60px]">This QR code no longer works</h1>
        <p className="trim mt-[12px] max-w-[300px] font-jakarta text-[10px] leading-[14px] text-white/80 tab:mt-[26px] tab:max-w-[600px] tab:text-[20px] tab:leading-[25px]">
          It may be an old sticker. Please scan the code on your table again, or ask our team for help.
        </p>
      </div>
    </div>
  );
}
