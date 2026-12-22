import type { Metadata } from "next";
import { Suspense } from "react";
import { getMenu } from "@/lib/data/menu";
import { getGuestTab, getTableByToken, tableHelpPending } from "@/lib/data/table";
import { getGuestSession } from "@/lib/session";
import { TableApp } from "./_components/table-app";
import { Wordmark } from "@/components/ui/wordmark";
import { IconQr } from "@/components/ui/icons";
import { Badge, Centered, TableHeader } from "./_components/ui";

export const metadata: Metadata = { title: "Order at your table" };

/** T-01: scanning a table's QR opens this page. No app download, no account. */
export default function TablePage({ params }: PageProps<"/t/[token]">) {
  return (
    // data-v2: the table QR follows the v2 Figma (22 Dec), so the colour tokens below are the v2 ones.
    <div data-screen="phone" data-v2 className="mx-auto min-h-dvh w-full max-w-[30rem] bg-bg font-jakarta text-fg tab:max-w-[834px]">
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

  const [menu, session, helpPending] = await Promise.all([getMenu(), getGuestSession(), tableHelpPending(table.id)]);
  const tab = session ? await getGuestTab(table, session.guestId) : null;
  return <TableApp token={token} table={table} menu={menu} tab={tab} helpPending={helpPending} />;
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

/** T-01, as the v2 Figma: a code that matches no table. The header has the logo only. */
function NotActive() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TableHeader tableNumber={null} />
      <Centered
        middle
        badge={
          <Badge tone="neutral">
            <IconQr className="size-[30px]" />
          </Badge>
        }
        title="This QR code no longer works"
        sub="It may be an old sticker. Please scan the code on your table again, or ask our team for help."
      />
    </div>
  );
}
