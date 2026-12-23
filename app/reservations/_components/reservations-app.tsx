"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { IconCalendar, IconPlus } from "@/components/ui/icons";
import { Wordmark } from "@/components/ui/wordmark";
import { staffSignOut } from "@/app/staff-actions";
import type { ReservationsDay } from "@/lib/data/reservations";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import { BookingDetail } from "./booking-detail";
import { BookingForm } from "./booking-form";
import { DayView } from "./day-view";
import { initials, serviceDayOf } from "./format";

type View = { kind: "day" } | { kind: "new" } | { kind: "booking"; id: string } | { kind: "edit"; id: string };

/**
 * The reservations screen, as the v2 Figma ("Celebr8Lyfe v2 · Reservations"): a narrow rail (Day view, New booking,
 * who's signed in), then the day view, the booking form or a booking's detail. Bookings and seatings from any screen
 * show here within 2 s (the "reservations" topic).
 */
export function ReservationsApp({ me, today, day }: { me: { name: string }; today: string; day: ReservationsDay }) {
  const router = useRouter();
  const { online } = useLive(["reservations"], { pollMs: 20_000 });
  const [view, setView] = useState<View>({ kind: "day" });

  const goToDay = (date: string) => {
    setView({ kind: "day" });
    router.push(date === today ? "/reservations" : `/reservations?date=${date}`, { scroll: false });
  };
  /** After booking or editing, open the booking on its own day. */
  const openBooking = (id: string, startsAt: string) => {
    const date = serviceDayOf(startsAt);
    if (date !== day.date) router.push(date === today ? "/reservations" : `/reservations?date=${date}`, { scroll: false });
    setView({ kind: "booking", id });
  };

  const booking = view.kind === "booking" || view.kind === "edit" ? day.bookings.find((b) => b.id === view.id) : undefined;

  return (
    <div className="flex min-h-dvh">
      <ConnectionBanner online={online} />
      <nav aria-label="Reservations" className="sticky top-0 flex h-dvh w-[92px] shrink-0 flex-col gap-[18px] border-r border-[#1f1d19] px-[10px] py-[20px]">
        <div className="flex justify-center">
          <Wordmark className="text-[20px]" onClick={() => goToDay(today)} />
        </div>
        <div className="flex flex-col gap-1">
          <RailLink on={view.kind === "day" || view.kind === "booking"} icon={<IconCalendar className="size-[22px]" />} label="Day view" onClick={() => setView({ kind: "day" })} />
          <RailLink on={view.kind === "new" || view.kind === "edit"} icon={<IconPlus className="size-[22px]" />} label="New booking" onClick={() => setView({ kind: "new" })} />
        </div>
        <div className="mt-auto flex justify-center">
          <button
            type="button"
            onClick={() => staffSignOut("reservations").then(() => location.reload())}
            aria-label={`${me.name} · Sign out`}
            title={`${me.name} · Sign out`}
            className="flex size-10 items-center justify-center rounded-full bg-[#2b2513] text-sm font-bold text-[#e2c778] active:opacity-75"
          >
            {initials(me.name)}
          </button>
        </div>
      </nav>

      <main className="min-w-0 flex-1 px-8 pb-10 pt-7 portrait:px-6">
        {view.kind === "day" && <DayView day={day} today={today} onDay={goToDay} onNew={() => setView({ kind: "new" })} onOpen={(id) => setView({ kind: "booking", id })} />}
        {view.kind === "new" && <BookingForm tables={day.tables} date={day.date >= today ? day.date : today} onDone={openBooking} onCancel={() => setView({ kind: "day" })} />}
        {view.kind === "edit" &&
          (booking ? (
            <BookingForm tables={day.tables} date={day.date} booking={booking} onDone={openBooking} onCancel={() => setView({ kind: "booking", id: booking.id })} />
          ) : (
            <Gone onBack={() => setView({ kind: "day" })} />
          ))}
        {view.kind === "booking" &&
          (booking ? <BookingDetail booking={booking} onEdit={() => setView({ kind: "edit", id: booking.id })} onBack={() => setView({ kind: "day" })} /> : <Gone onBack={() => setView({ kind: "day" })} />)}
      </main>
    </div>
  );
}

function RailLink({ on, icon, label, onClick }: { on: boolean; icon: React.ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? "page" : undefined}
      className={cn("flex w-full flex-col items-center gap-1 rounded-[12px] px-0.5 py-2.5 text-center text-[12px] font-semibold leading-[14.4px] active:opacity-75", on ? "bg-[#1f1c16] text-gold" : "text-[#bdb7aa]")}
    >
      {icon}
      {label}
    </button>
  );
}

/** The booking was opened from another day's list, or has just been deleted with its table. */
function Gone({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 pt-10">
      <p className="text-muted">That booking isn&apos;t on this day&apos;s list any more.</p>
      <button type="button" onClick={onBack} className="min-h-11 rounded-xl bg-overlay px-[18px] text-sm font-semibold text-[#e8e4da] active:opacity-75">
        Back to the day view
      </button>
    </div>
  );
}
