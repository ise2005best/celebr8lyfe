"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Wordmark } from "@/components/ui/wordmark";
import { IconCheck } from "@/components/ui/icons";
import { timer } from "@/components/staff/format";
import { SoundBanner } from "@/components/staff/sound-banner";
import { useChimeOnNew, useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import { staffSignOut } from "@/app/staff-actions";
import { KioskPayDialog } from "@/app/waiter/_components/dialogs";
import type { StationView, Ticket } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import type { Station } from "@/lib/types";
import { setLines } from "../actions";

/** Minutes since the order reached the station before the timer turns amber, then red. */
const WARN_MIN = 8;
const LATE_MIN = 15;

/** B-01…B-03: tickets in order of arrival, a timer that turns amber then red, one tap to mark Ready. */
export function StationApp({ station, name, staffName, view }: { station: Station; name: string; staffName: string; view: StationView }) {
  // The bar also listens to the floor, so a pay-at-the-bar order shows as paid as soon as a waiter takes payment.
  const { online } = useLive(station === "bar" ? [`station:${station}`, "floor"] : [`station:${station}`], { pollMs: 20_000 });
  const now = useNow(1000);
  const { run, pending, error } = useRun();
  const [paying, setPaying] = useState<Ticket | null>(null);
  useChimeOnNew(view.tickets.map((t) => t.orderId), "ticket");

  const fresh = view.tickets.filter((t) => t.lines.every((l) => l.status === "sent")).length;
  const late = now ? view.tickets.filter((t) => now - new Date(t.sentAt).getTime() >= LATE_MIN * 60_000).length : 0;

  return (
    <div className="flex min-h-dvh flex-col">
      <ConnectionBanner online={online} />
      <SoundBanner what="new orders" />
      <header className="flex items-center gap-5 border-b border-line px-6 py-3">
        <Wordmark
          className="text-[24px]"
          onClick={() => {
            setPaying(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
        <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
        <span className="tnum text-muted">
          {view.tickets.length} open {view.tickets.length === 1 ? "ticket" : "tickets"}
          {fresh > 0 && <span className="font-semibold text-fg"> · {fresh} new</span>}
          {late > 0 && <span className="text-bad"> · {late} over {LATE_MIN} min</span>}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted">{staffName}</span>
          <button type="button" onClick={() => staffSignOut(station).then(() => location.reload())} className="min-h-11 rounded-lg bg-raised px-4 text-sm font-medium">
            Sign out
          </button>
        </div>
      </header>

      {error && <p className="mx-6 mt-4 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}

      {view.pickups.length > 0 && (
        <section className="border-b border-line px-6 py-4" aria-label="Ready for pickup">
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-subtle">Ready for pickup at the bar</h2>
          <div className="flex gap-3 overflow-x-auto">
            {view.pickups.map((p) => (
              <div key={p.orderId} role="group" aria-label={`Order #${p.number}`} className="flex shrink-0 items-center gap-4 rounded-xl bg-ok/10 py-2 pl-4 pr-2 ring-1 ring-ok/40">
                <div>
                  <div className="tnum text-2xl font-semibold leading-tight">#{p.number}</div>
                  <div className="text-sm text-muted">
                    {p.guestName ?? "Guest"} · {p.lines.reduce((s, l) => s + l.quantity, 0)} items
                  </div>
                </div>
                <Button variant="ok" disabled={pending} onClick={() => run(() => setLines({ station, lineIds: p.lines.map((l) => l.id), status: "collected" }))}>
                  Collected
                </Button>
              </div>
            ))}
          </div>
        </section>
      )}

      <main className="flex-1 p-6">
        {view.tickets.length === 0 ? (
          <div className="flex h-full min-h-[50dvh] flex-col items-center justify-center gap-2 text-center">
            <p className="text-2xl font-semibold tracking-tight">No open tickets</p>
            <p className="text-muted">New orders appear here in the order they arrive.</p>
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(19rem,1fr))] items-start gap-4">
            {view.tickets.map((t) => (
              <TicketCard
                key={t.orderId}
                ticket={t}
                now={now}
                busy={pending}
                onStart={() => run(() => setLines({ station, lineIds: t.lines.filter((l) => l.status === "sent").map((l) => l.id), status: "preparing" }))}
                onReady={() => run(() => setLines({ station, lineIds: t.lines.filter((l) => l.status === "sent" || l.status === "preparing").map((l) => l.id), status: "ready" }))}
                onPaid={() => setPaying(t)}
              />
            ))}
          </div>
        )}
      </main>

      {paying && paying.unpaidKobo !== null && (
        <KioskPayDialog
          screen="bar"
          order={{ orderId: paying.orderId, number: paying.number, seat: paying.source.includes("Table") ? paying.source.replace(/.*Table /, "") : "bar", guestName: paying.guestName, totalKobo: paying.unpaidKobo, createdAt: paying.sentAt }}
          onClose={() => setPaying(null)}
        />
      )}
    </div>
  );
}

function TicketCard({ ticket, now, busy, onStart, onReady, onPaid }: { ticket: Ticket; now: number; busy: boolean; onStart: () => void; onReady: () => void; onPaid: () => void }) {
  const mins = now ? (now - new Date(ticket.sentAt).getTime()) / 60_000 : 0;
  const tone = mins >= LATE_MIN ? "late" : mins >= WARN_MIN ? "warn" : "ok";
  const notStarted = ticket.lines.some((l) => l.status === "sent");
  // New until someone taps Start (or Ready): nothing on it has been touched yet.
  const isNew = ticket.lines.every((l) => l.status === "sent");

  return (
    <article
      className={cn(
        "flex animate-rise flex-col overflow-hidden rounded-xl bg-raised ring-2",
        tone === "late" ? "ring-bad" : tone === "warn" ? "ring-warn" : isNew ? "ring-gold" : "ring-transparent",
      )}
    >
      <header className={cn("flex items-start justify-between gap-3 px-4 py-3", tone === "late" ? "bg-bad/15" : tone === "warn" ? "bg-warn/12" : "bg-overlay")}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="tnum text-3xl font-semibold leading-none tracking-tight">#{ticket.number}</span>
            {isNew && <span className="rounded-md bg-gold px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-black">New</span>}
          </div>
          <div className="mt-1 truncate text-sm font-medium">{ticket.source}</div>
          {ticket.guestName && <div className="truncate text-xs text-muted">{ticket.guestName}</div>}
        </div>
        <div className={cn("tnum text-2xl font-semibold", tone === "late" ? "text-bad" : tone === "warn" ? "text-warn" : "text-muted")} aria-label="Time since the order arrived">
          {timer(ticket.sentAt, now)}
        </div>
      </header>

      {ticket.unpaidKobo !== null && (
        <div className="flex items-center justify-between gap-3 bg-warn/10 px-4 py-2">
          <span className="text-sm font-semibold text-warn">
            Unpaid · <span className="tnum">{formatNaira(ticket.unpaidKobo)}</span>
          </span>
          <button type="button" onClick={onPaid} className="min-h-10 rounded-lg bg-raised px-3 text-sm font-medium">
            Paid on POS
          </button>
        </div>
      )}

      <ul className="flex flex-col gap-3 px-4 py-4">
        {ticket.lines.map((l) => (
          <li key={l.id} className={cn("flex gap-3", l.status === "ready" && "opacity-50")}>
            <span className="tnum w-8 shrink-0 text-xl font-semibold">{l.quantity}×</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-lg font-semibold leading-snug">
                {l.name}
                {l.status === "ready" && <IconCheck className="h-5 w-5 text-ok" aria-label="Ready" />}
              </div>
              {l.options.length > 0 && <div className="text-base text-muted">{l.options.join(" · ")}</div>}
              {l.notes && <div className="mt-0.5 rounded-md bg-warn/12 px-2 py-1 text-sm font-medium text-warn">{l.notes}</div>}
              {l.status === "preparing" && <div className="mt-1 text-xs font-medium text-warn">Preparing</div>}
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-auto grid grid-cols-[auto_1fr] gap-2 border-t border-line p-3">
        <Button variant="secondary" size="lg" className="bg-white/10 hover:bg-white/15" disabled={busy || !notStarted} onClick={onStart}>
          Start
        </Button>
        <Button size="lg" disabled={busy} onClick={onReady}>
          Ready
        </Button>
      </div>
    </article>
  );
}
