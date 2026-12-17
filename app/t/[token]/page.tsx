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

function NotActive() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 px-8 text-center">
      <Wordmark className="text-[44px]" />
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">This table code isn&apos;t active</h1>
      <p className="text-muted">It may have been replaced. Please ask a member of our team, and they&apos;ll help you order.</p>
    </div>
  );
}
