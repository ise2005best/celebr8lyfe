import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffSignIn } from "@/components/staff/staff-sign-in";
import { getMenu } from "@/lib/data/menu";
import { getStaffFor, getStock, getWaiterView } from "@/lib/data/staff";
import { getStaffSession } from "@/lib/session";
import { WaiterApp } from "./_components/waiter-app";
import { Wordmark } from "@/components/ui/wordmark";

export const metadata: Metadata = { title: "Waiter", manifest: "/manifests/waiter.webmanifest", appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Waiter" } };

/** W-01…W-08: the waiter tablet (iPad Pro, either orientation). Staff sign in with a PIN; a shift lasts 12 hours. */
export default function WaiterPage() {
  return (
    <div data-screen="staff" className="min-h-dvh bg-bg">
      <Suspense fallback={<Loading />}>
        <WaiterLoader />
      </Suspense>
    </div>
  );
}

async function WaiterLoader() {
  const session = await getStaffSession("waiter");
  if (!session || (session.role !== "waiter" && session.role !== "manager")) {
    return <StaffSignIn screen="waiter" staff={await getStaffFor(["waiter", "manager"])} />;
  }
  const [view, menu, stock] = await Promise.all([getWaiterView(), getMenu(), getStock()]);
  return <WaiterApp me={{ id: session.staffId, name: session.name, role: session.role }} view={view} menu={menu} stock={stock} />;
}

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Wordmark className="text-[44px]" />
    </div>
  );
}
