"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Wordmark } from "@/components/ui/wordmark";
import { IconCheck, IconClock, IconWarning } from "@/components/ui/icons";
import { Pill } from "@/components/ui/pill";
import { timer } from "@/components/staff/format";
import { SoundBanner } from "@/components/staff/sound-banner";
import { useChimeOnNew, useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import { staffSignOut } from "@/app/staff-actions";
import { KioskPayDialog } from "@/app/waiter/_components/dialogs";
import type { LowStock, StationView, Ticket } from "@/lib/data/staff";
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
  // "stock" brings low-stock alerts (B-05) as soon as an order or a waiter's count changes an ingredient.
  const { online } = useLive(station === "bar" ? [`station:${station}`, "floor", "stock"] : [`station:${station}`, "stock"], { pollMs: 20_000 });
  const now = useNow(1000);
  // Each ticket locks on its own while its tap is in flight (or held offline), so the rest of the board stays usable.
  const { runFor, isBusy, error } = useRun();
  const [paying, setPaying] = useState<Ticket | null>(null);
  useChimeOnNew(view.tickets.map((t) => t.orderId), "ticket");
  // B-05: chimes when an ingredient turns low, and again when it runs out.
  useChimeOnNew(view.lowStock.map((i) => `${i.id}:${i.state}`), "alert");

  const fresh = view.tickets.filter((t) => t.lines.every((l) => l.status === "sent")).length;
  const late = now ? view.tickets.filter((t) => now - new Date(t.sentAt).getTime() >= LATE_MIN * 60_000).length : 0;

  const isNew = (t: Ticket) => t.lines.every((l) => l.status === "sent");
  const newTickets = view.tickets.filter(isNew);
  const started = view.tickets.filter((t) => !isNew(t));
  const clock = now ? new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }).format(new Date(now)) : "";
  const ticketCard = (t: Ticket) => (
    <TicketCard
      key={t.orderId}
      ticket={t}
      now={now}
      busy={isBusy(t.orderId)}
      onStart={() => runFor(t.orderId, () => setLines({ station, lineIds: t.lines.filter((l) => l.status === "sent").map((l) => l.id), status: "preparing" }))}
      onReady={() => runFor(t.orderId, () => setLines({ station, lineIds: t.lines.filter((l) => l.status === "sent" || l.status === "preparing").map((l) => l.id), status: "ready" }))}
      onPaid={() => setPaying(t)}
    />
  );

  return (
    <div className="flex min-h-dvh flex-col">
      <ConnectionBanner online={online} />
      <SoundBanner what="new orders" />
      <header className="flex items-center gap-[18px] border-b border-[#1f1d19] px-6 py-3.5">
        <Wordmark
          className="text-[20px]"
          onClick={() => {
            setPaying(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
        <h1 className="font-display text-[32px] leading-none">{name}</h1>
        <span className="tnum text-sm text-muted">
          {view.tickets.length} open {view.tickets.length === 1 ? "ticket" : "tickets"}
          {fresh > 0 && <span className="font-semibold text-fg"> · {fresh} new</span>}
          {late > 0 && <span className="text-[#f28b80]"> · {late} over {LATE_MIN} min</span>}
        </span>
        <div className="ml-auto flex items-center gap-3.5">
          <span className="tnum text-lg font-semibold">{clock}</span>
          {online ? <Pill tone="ok">Live</Pill> : <Pill tone="bad">No connection</Pill>}
          <button type="button" onClick={() => staffSignOut(station).then(() => location.reload())} className="min-h-11 rounded-xl bg-overlay px-[18px] text-sm font-semibold text-[#e8e4da] active:opacity-75">
            {staffName} · Sign out
          </button>
        </div>
      </header>

      {error && <p className="mx-6 mt-4 rounded-xl bg-[#331613] px-3 py-2 text-sm text-[#f28b80]">{error}</p>}

      <main className="flex-1 px-[22px] pb-7 pt-[18px]">
        {view.lowStock.length > 0 && (
          <ul aria-label="Low stock" className="mb-3.5 flex flex-col gap-2">
            {view.lowStock.map((i) => (
              <LowStockAlert key={i.id} item={i} />
            ))}
          </ul>
        )}
        <div className="grid items-start gap-3.5 landscape:grid-cols-[1.1fr_1.1fr_0.9fr] portrait:grid-cols-2">
          <Column title="New" count={newTickets.length} hint="Oldest first · chimes on arrival">
            {newTickets.length === 0 ? <Empty>New orders appear here in the order they arrive.</Empty> : newTickets.map(ticketCard)}
          </Column>
          <Column title="Started" count={started.length} hint={`Amber at ${WARN_MIN} min · red at ${LATE_MIN}`}>
            {started.length === 0 ? <Empty>Tap Start on a ticket when you begin it.</Empty> : started.map(ticketCard)}
          </Column>
          <Column title="Ready" count={view.pickups.length} hint="Waiting to be picked up" className="portrait:col-span-2">
            {view.pickups.length === 0 ? (
              <Empty>{station === "bar" ? "Kiosk orders wait here until the guest collects them." : "Ready food goes to the waiter's tablet."}</Empty>
            ) : (
              view.pickups.map((p) => (
                <article key={p.orderId} role="group" aria-label={`Order #${p.number}`} className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-start gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="tnum font-display text-2xl leading-[1.05]">#{p.number} Kiosk</div>
                      <div className="mt-0.5 text-sm text-muted">{p.guestName ?? "Guest"}</div>
                    </div>
                    <TimeChip tone="ready">{timer(p.readyAt, now)}</TimeChip>
                  </div>
                  <div className="border-t border-line" />
                  <Lines lines={p.lines} />
                  <div className="text-sm text-faint">Guest collects at the bar</div>
                  <button
                    type="button"
                    disabled={isBusy(p.orderId)}
                    onClick={() => runFor(p.orderId, () => setLines({ station, lineIds: p.lines.map((l) => l.id), status: "collected" }))}
                    className="min-h-14 w-full rounded-xl bg-[#7fd3a0] text-base font-semibold text-black active:opacity-75 disabled:opacity-50"
                  >
                    Collected
                  </button>
                </article>
              ))
            )}
          </Column>
        </div>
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

function Column({ title, count, hint, className, children }: { title: string; count: number; hint: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("min-w-0 rounded-[18px] bg-[#0e0e0d] p-3.5", className)} aria-label={title}>
      <div className="mx-1 mb-3 mt-0.5 flex items-baseline gap-2.5">
        <h2 className="text-[17px] font-bold">{title}</h2>
        <span className="tnum font-bold text-gold">{count}</span>
        <span className="ml-auto text-right text-sm text-faint">{hint}</span>
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-1 py-6 text-center text-sm text-faint">{children}</p>;
}

function TimeChip({ tone, children }: { tone: "ok" | "warn" | "late" | "ready"; children: React.ReactNode }) {
  const tones = { ok: "bg-[#1f1d19] text-[#e8e4da]", warn: "bg-[#2e2210] text-[#f2b65a]", late: "bg-[#331613] text-[#f28b80]", ready: "bg-[#12291c] text-[#7fd3a0]" };
  return (
    <span className={cn("tnum inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[15px] font-bold", tones[tone])} aria-label="Time since the order arrived">
      <IconClock className="size-4" />
      {children}
    </span>
  );
}

function Lines({ lines }: { lines: Ticket["lines"] }) {
  return (
    <ul>
      {lines.map((l) => (
        <li key={l.id} className={cn("py-2", l.status === "ready" && "opacity-50")}>
          <div className="flex items-baseline gap-2.5 text-lg">
            <span className="tnum w-6 shrink-0 font-bold">{l.quantity}×</span>
            <span className="font-semibold">{l.name}</span>
            {l.status === "ready" && <IconCheck className="size-5 self-center text-ok" aria-label="Ready" />}
          </div>
          {l.options.length > 0 && <div className="pl-[34px] text-sm text-muted">{l.options.join(" · ")}</div>}
          {l.notes && <div className="ml-[34px] mt-1.5 rounded-lg bg-[#2b2513] px-2.5 py-1.5 text-sm font-semibold text-[#e2c778]">Note: {l.notes}</div>}
        </li>
      ))}
    </ul>
  );
}

function TicketCard({ ticket, now, busy, onStart, onReady, onPaid }: { ticket: Ticket; now: number; busy: boolean; onStart: () => void; onReady: () => void; onPaid: () => void }) {
  const mins = now ? (now - new Date(ticket.sentAt).getTime()) / 60_000 : 0;
  const tone = mins >= LATE_MIN ? "late" : mins >= WARN_MIN ? "warn" : "ok";
  // New until someone taps Start (or Ready): nothing on it has been touched yet.
  const isNew = ticket.lines.every((l) => l.status === "sent");

  return (
    <article
      className={cn(
        "flex animate-rise flex-col gap-2 rounded-2xl border bg-surface p-4",
        isNew ? "border-gold" : tone === "late" ? "border-[#6b2c27]" : tone === "warn" ? "border-[#5c4726]" : "border-line",
      )}
    >
      <div className="flex items-start gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex items-center gap-2">
            {isNew ? (
              <span className="inline-flex h-6 items-center gap-1.5 rounded-full bg-gold px-2.5 text-xs font-semibold text-black">
                <i className="block size-1.5 rounded-full bg-current" aria-hidden />
                New
              </span>
            ) : (
              <Pill tone="gold">Preparing</Pill>
            )}
            <span className="tnum text-sm font-semibold text-muted">#{ticket.number}</span>
          </div>
          <div className="truncate font-display text-2xl leading-[1.05]">{ticket.source}</div>
          {ticket.guestName && <div className="mt-0.5 truncate text-sm text-muted">{ticket.guestName}</div>}
        </div>
        <TimeChip tone={tone}>{timer(ticket.sentAt, now)}</TimeChip>
      </div>

      {ticket.unpaidKobo !== null && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#2e2210] px-3 py-2">
          <span className="text-sm font-semibold text-[#f2b65a]">
            Unpaid · <span className="tnum">{formatNaira(ticket.unpaidKobo)}</span>
          </span>
          <button type="button" onClick={onPaid} className="min-h-10 rounded-xl bg-overlay px-3 text-sm font-semibold text-[#e8e4da] active:opacity-75">
            Paid on POS
          </button>
        </div>
      )}

      <div className="border-t border-line" />
      <Lines lines={ticket.lines} />

      {isNew ? (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <Button size="lg" className="min-h-14 font-semibold" disabled={busy} onClick={onStart}>
            Start
          </Button>
          <Button size="lg" variant="secondary" className="min-h-14 font-semibold" disabled={busy} onClick={onReady}>
            Ready
          </Button>
        </div>
      ) : (
        <button type="button" disabled={busy} onClick={onReady} className="min-h-14 w-full rounded-xl bg-[#7fd3a0] text-base font-semibold text-black active:opacity-75 disabled:opacity-50">
          Ready
        </button>
      )}
    </article>
  );
}

const amount = (n: number, unit: LowStock["unit"]) => `${new Intl.NumberFormat("en-NG", { maximumFractionDigits: 1 }).format(n)}${unit === "piece" ? "" : ` ${unit}`}`;

function listNames(names: string[]) {
  const shown = names.length > 4 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  return shown.length === 1 ? shown[0] : `${shown.slice(0, -1).join(", ")} and ${shown[shown.length - 1]}`;
}

/**
 * B-05, v2 Figma ("Bar tickets + low stock"): amber while low, red once out; stays until stock is added. No recipes.
 * Red too when some is left but not enough for one more of an item (I-04): that item is sold out on the menus.
 */
function LowStockAlert({ item }: { item: LowStock }) {
  const out = item.state === "out";
  const empty = item.stock <= 0;
  const soldOut = item.soldOut.length > 0 ? `${listNames(item.soldOut)} ${item.soldOut.length === 1 ? "is" : "are"} now sold out on the kiosk and tables` : null;
  const detail = out
    ? empty
      ? (soldOut ?? "Stays here until stock is added")
      : [`Only ${amount(item.stock, item.unit)} left`, soldOut, "stays here until stock is added"].filter(Boolean).join(" · ")
    : [`${amount(item.stock, item.unit)} left`, item.lowAt !== null && `low-stock level ${amount(item.lowAt, item.unit)}`, "stays here until stock is added"].filter(Boolean).join(" · ");
  return (
    <li role="alert" className={cn("flex items-center gap-3 rounded-[14px] border px-4 py-3", out ? "border-[#f28b8033] bg-[#331613]" : "border-[#f2b65a33] bg-[#2e2210]")}>
      <IconWarning className={cn("size-[22px] shrink-0", out ? "text-[#f28b80]" : "text-[#f2b65a]")} />
      <div className="min-w-0 flex-1 text-sm leading-[20.3px]">
        <p className={cn("font-bold", out ? "text-[#f28b80]" : "text-[#f2b65a]")}>{out ? (empty ? `${item.name} has run out` : `${item.name} is too low to serve`) : `${item.name} is running low`}</p>
        <p className="text-[#e8e4da]">{detail}</p>
      </div>
    </li>
  );
}
