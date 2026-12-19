import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { getTableNumbers } from "@/lib/data/kiosk";
import { getMenu } from "@/lib/data/menu";
import { env } from "@/lib/env";
import { KioskApp } from "./_components/kiosk-app";

export const metadata: Metadata = { title: "Order here", manifest: "/manifests/kiosk.webmanifest", appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Kiosk" } };

export default function KioskPage() {
  return (
    <div data-screen="kiosk" className="mx-auto flex h-dvh w-full flex-col overflow-hidden bg-bg portrait:max-w-[calc(100dvh*0.5625)] tablet-portrait:max-w-none">
      <Suspense fallback={<KioskSplash />}>
        <KioskLoader />
      </Suspense>
    </div>
  );
}

async function KioskLoader() {
  await connection();
  const [menu, tables] = await Promise.all([getMenu(), getTableNumbers()]);
  return <KioskApp menu={menu} tables={tables} simulator={env.paymentSimulatorEnabled && !env.paystackSecretKey} />;
}

function KioskSplash() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4">
      <div className="text-2xl font-semibold tracking-tight">No. 8 Reserve</div>
      <div className="h-1 w-24 overflow-hidden rounded-full bg-raised">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-fg" />
      </div>
    </div>
  );
}
