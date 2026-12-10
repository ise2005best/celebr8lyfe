import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { StaffSignIn } from "@/components/staff/staff-sign-in";
import { getStaffFor, getStationView } from "@/lib/data/staff";
import { getStaffSession } from "@/lib/session";
import type { Station } from "@/lib/types";
import { StationApp } from "./_components/station-app";

export const metadata: Metadata = { title: "Station" };

const NAMES: Record<Station, string> = { bar: "Bar", kitchen: "Kitchen" };

/** B-01…B-03: the bar or kitchen screen (iPad, mainly landscape). Stays signed in for 30 days. */
export default function StationPage({ params }: PageProps<"/station/[station]">) {
  return (
    <div data-screen="staff" className="min-h-dvh bg-bg">
      <Suspense fallback={<div className="min-h-dvh" />}>
        <StationLoader params={params} />
      </Suspense>
    </div>
  );
}

async function StationLoader({ params }: { params: Promise<{ station: string }> }) {
  const { station: raw } = await params;
  if (raw !== "bar" && raw !== "kitchen") notFound();
  const station: Station = raw;

  const session = await getStaffSession(station);
  if (!session || (session.role !== station && session.role !== "manager")) {
    return <StaffSignIn screen={station} title={`${NAMES[station]} screen`} staff={await getStaffFor([station, "manager"])} />;
  }
  const view = await getStationView(station);
  return <StationApp station={station} name={NAMES[station]} staffName={session.name} view={view} />;
}
