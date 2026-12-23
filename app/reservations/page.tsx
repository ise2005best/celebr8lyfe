import type { Metadata } from "next";
import { Suspense } from "react";
import { StaffSignIn } from "@/components/staff/staff-sign-in";
import { Wordmark } from "@/components/ui/wordmark";
import { getReservationsDay, serviceDay } from "@/lib/data/reservations";
import { getStaffFor } from "@/lib/data/staff";
import { getStaffSession } from "@/lib/session";
import { ReservationsApp } from "./_components/reservations-app";

export const metadata: Metadata = {
  title: "Reservations",
  manifest: "/manifests/reservations.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "Reservations" },
};

/** R-01…R-05: the reservation manager's screen (iPad, either orientation). Only they and the manager sign in here. */
export default function ReservationsPage({ searchParams }: PageProps<"/reservations">) {
  return (
    <div data-screen="staff" className="min-h-dvh bg-bg">
      <Suspense fallback={<Loading />}>
        <ReservationsLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ReservationsLoader({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const session = await getStaffSession("reservations");
  if (!session || (session.role !== "reservation_manager" && session.role !== "manager")) {
    return <StaffSignIn screen="reservations" staff={await getStaffFor(["reservation_manager", "manager"])} />;
  }
  const raw = (await searchParams).date;
  const date = typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : serviceDay();
  const day = await getReservationsDay(date);
  return <ReservationsApp me={{ name: session.name }} today={serviceDay()} day={day} />;
}

function Loading() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Wordmark className="text-[44px]" />
    </div>
  );
}
