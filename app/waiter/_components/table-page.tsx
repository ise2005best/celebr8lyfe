"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { IconMore } from "@/components/ui/icons";
import { Pill } from "@/components/ui/pill";
import { hhmm, since } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import type { FloorLine, FloorOrder, FloorTab, FloorTable } from "@/lib/data/staff";
import { describeSplit, formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu } from "@/lib/types";
import { closeTable, confirmOrder, openTable, seatReservation, serveLines } from "../actions";
import { TurnDownDialog, VoidRequestDialog } from "./dialogs";
import { OrderForGuest } from "./order-pad";
import { TakePayment } from "./take-payment";
import { ActionButton, Breakdown, Card, Choice, ErrorNote, PageHeader, Row, StatePill, lineState, tabLabel } from "./ui";
import type { Me, PanelIntent } from "./waiter-app";

type Page = { kind: "table" } | { kind: "order" } | { kind: "pay"; tabId: string };

const live = (l: FloorLine) => l.status !== "removed" && l.status !== "voided";
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * W-01, W-02, W-05, W-06, W-08 (v2 Figma "Table: …", 22 Dec): a table is its own page beside the alerts, with the
 * first order to confirm, what's ready, every line with its state and a ••• menu, and the bill. Order for a guest and
 * Take payment are pages of their own; Turn down and Request void are dialogs.
 */
export function TablePage({ me, table, intent, menu, onClose }: { me: Me; table: FloorTable; intent: PanelIntent; menu: Menu; onClose: () => void }) {
  const [page, setPage] = useState<Page>(() => {
    if (intent.mode === "order") return { kind: "order" };
    if (intent.mode === "pay") {
      const tab = table.tabs.find((t) => t.id === intent.tabId) ?? table.tabs.find((t) => t.billRequested) ?? table.tabs.find((t) => t.balanceKobo > 0);
      if (tab && canPay(tab)) return { kind: "pay", tabId: tab.id };
    }
    return { kind: "table" };
  });
  const top = useRef<HTMLDivElement>(null);
  // Braces: scrollIntoView returns a promise in newer browsers, and an effect may only return a clean-up function.
  useEffect(() => {
    top.current?.scrollIntoView({ block: "start" });
  }, [page.kind]);

  // Escape steps back: from a sub-page to the table, from the table to the floor.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector("[aria-modal=true]")) return;
      if (page.kind === "table") onClose();
      else setPage({ kind: "table" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [page.kind, onClose]);

  const back = () => setPage({ kind: "table" });
  const payTab = page.kind === "pay" ? table.tabs.find((t) => t.id === page.tabId) : undefined;

  return (
    <div ref={top} className="scroll-mt-0 px-6 pb-8 pt-[22px]">
      {page.kind === "order" ? (
        <OrderForGuest table={table} menu={menu} initialTabId={intent.tabId} onBack={back} onSent={back} />
      ) : page.kind === "pay" && payTab ? (
        <TakePayment table={table} tab={payTab} onBack={back} onPaid={back} />
      ) : (
        <TableView me={me} table={table} onClose={onClose} onOrder={() => setPage({ kind: "order" })} onPay={(tabId) => setPage({ kind: "pay", tabId })} />
      )}
    </div>
  );
}

/** Everything on the bill has reached the guest, nothing waits for the waiter, and something is still owed. */
function canPay(tab: FloorTab) {
  const onBill = tab.orders.filter((o) => o.status === "sent" || o.status === "completed").flatMap((o) => o.lines.filter(live));
  const waiting = tab.orders.some((o) => o.status === "awaiting_confirmation");
  return tab.balanceKobo > 0 && !waiting && onBill.length > 0 && onBill.every((l) => l.status === "served" || l.status === "collected");
}

function TableView({ me, table, onClose, onOrder, onPay }: { me: Me; table: FloorTable; onClose: () => void; onOrder: () => void; onPay: (tabId: string) => void }) {
  const now = useNow(30_000);
  const { run, pending, error } = useRun();
  const [filter, setFilter] = useState<string>(() => table.tabs.find((t) => t.type === "shared")?.id ?? "all");
  const [turnDown, setTurnDown] = useState<FloorOrder | null>(null);
  const [voidLine, setVoidLine] = useState<{ line: FloorLine; tab: FloorTab } | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const tabs = table.tabs;
  const shown = filter === "all" ? tabs : tabs.filter((t) => t.id === filter);
  const allOrders = tabs.flatMap((t) => t.orders.map((o) => ({ o, t })));
  const firstOrder = allOrders.find(({ o }) => o.status === "awaiting_confirmation");
  const ready = allOrders.filter(({ o }) => o.status === "sent").flatMap(({ o, t }) => o.lines.filter((l) => l.status === "ready").map((l) => ({ l, t })));
  const settled = tabs.length > 0 && tabs.every((t) => t.balanceKobo <= 0);
  const reservation = table.reservation;
  const free = table.status === "free";
  const opener = firstOrder ? firstOrder.o.lines[0]?.placedBy : null;

  const sub = free
    ? `${table.section} · free`
    : [
        table.section,
        table.openedAt && `opened ${hhmm(table.openedAt)}${opener ? ` by ${opener} (QR)` : ""}`,
        table.guestCount > 0 && plural(table.guestCount, "guest"),
        tabs.length > 1 && `${tabs.length} tabs`,
      ]
        .filter(Boolean)
        .join(" · ");

  return (
    <>
      <PageHeader
        title={`Table ${table.number}`}
        sub={sub}
        onBack={onClose}
        action={
          !free && (
            <button type="button" onClick={onOrder} className="min-h-11 shrink-0 rounded-xl bg-gold-soft px-[18px] text-sm font-semibold text-gold active:opacity-75">
              Order for a guest
            </button>
          )
        }
      />

      <div className="mt-[18px] flex flex-col gap-3.5">
        {error && <ErrorNote>{error}</ErrorNote>}

        {reservation && (!free || !reservation.holding) && (
          <p className="rounded-2xl border border-gold-line bg-gold-soft px-4 py-3 text-sm text-gold">
            Booked for {hhmm(reservation.startsAt)}: {reservation.guestName}, party of {reservation.partySize}
            {reservation.notes ? `. ${reservation.notes}` : ""}
          </p>
        )}

        {free ? (
          <Card className="flex flex-col items-center gap-4 px-6 py-14 text-center">
            {reservation?.holding ? (
              <>
                <StatePill label="Reserved" tone="neutral" />
                <p className="text-lg font-semibold">
                  {reservation.guestName} · {hhmm(reservation.startsAt)} · party of {reservation.partySize}
                </p>
                {reservation.notes && <p className="max-w-md text-sm text-gold">{reservation.notes}</p>}
                <p className="max-w-md text-sm text-muted">The table&apos;s QR takes no orders until the party is seated. Seat them when they arrive.</p>
                <Button className="min-h-[52px] px-8 text-sm font-semibold" disabled={pending} onClick={() => run(() => seatReservation({ reservationId: reservation.id }))}>
                  Seat guests
                </Button>
              </>
            ) : (
              <>
                <p className="text-lg font-semibold">This table is free.</p>
                <p className="max-w-md text-sm text-muted">Guests usually open it by scanning the QR code. You can also open it and order for them.</p>
                <Button className="min-h-[52px] px-8 text-sm font-semibold" disabled={pending} onClick={() => run(() => openTable({ tableId: table.id }), onOrder)}>
                  Open table and order
                </Button>
              </>
            )}
          </Card>
        ) : (
          <>
            {firstOrder && (
              <section className="rounded-2xl border border-gold bg-[#17150f] p-[18px]">
                <h2 className="text-base font-bold">First order is waiting for you</h2>
                <p className="mt-1 text-sm text-muted">
                  Nobody at this table can order more or pay until you confirm.{opener ? ` ${opener} can still remove items until then.` : ""}
                </p>
                <div className="mt-3.5 grid grid-cols-[5fr_7fr] gap-2.5">
                  <ActionButton tint disabled={pending} onClick={() => setTurnDown(firstOrder.o)}>
                    Turn down
                  </ActionButton>
                  <ActionButton primary disabled={pending} onClick={() => run(() => confirmOrder({ orderId: firstOrder.o.id, accept: true }))}>
                    Confirm order
                  </ActionButton>
                </div>
              </section>
            )}

            {ready.length > 0 && <ReadyBanner ready={ready} busy={pending} onServed={() => run(() => serveLines({ lineIds: ready.map((r) => r.l.id) }))} />}

            {tabs.length > 0 && (
              <Card className="px-[18px] py-1.5">
                {tabs.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-2.5 pt-3" role="group" aria-label="Which bill">
                    <Choice on={filter === "all"} onClick={() => setFilter("all")} className="h-10">
                      All tabs <span className="tnum opacity-80">{formatNaira(tabs.reduce((s, t) => s + t.totalKobo, 0))}</span>
                    </Choice>
                    {tabs.map((t) => (
                      <Choice key={t.id} on={filter === t.id} onClick={() => setFilter(t.id)} className="h-10">
                        {tabLabel(t)} <span className="tnum opacity-80">{formatNaira(t.totalKobo)}</span>
                      </Choice>
                    ))}
                  </div>
                )}
                <Lines
                  tabs={shown}
                  menuFor={menuFor}
                  setMenuFor={setMenuFor}
                  busy={pending}
                  onServe={(l) => run(() => serveLines({ lineIds: [l.id] }))}
                  onVoid={(line, tab) => setVoidLine({ line, tab })}
                  onTurnDown={() => firstOrder && setTurnDown(firstOrder.o)}
                />
                <p className="py-3 text-sm text-[#a39e93]">
                  {firstOrder
                    ? `Sent from ${opener ? `${opener}'s` : "a guest's"} phone at ${hhmm(firstOrder.o.createdAt)}${now ? ` · ${since(firstOrder.o.createdAt, now).toLowerCase()} ago` : ""}`.replace(" · just now ago", " · just now")
                    : "Items already sent to the bar or kitchen can only come off with a void: tap ••• and Request void."}
                </p>
              </Card>
            )}

            {shown.map((tab) => (
              <BillCard key={tab.id} tab={tab} titled={tabs.length > 1} onPay={() => onPay(tab.id)} />
            ))}

            {tabs.some((t) => t.guests.length > 0) && (
              <Card className="p-[18px]">
                <h2 className="text-sm font-semibold">Guests at this table</h2>
                <ul className="mt-2">
                  {tabs.flatMap((t) =>
                    t.guests.map((g) => (
                      <li key={`${t.id}-${g}`} className="flex items-center gap-2.5 py-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#2b2513] text-[13px] font-bold text-[#e2c778]">{g.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-bold">{g}</span>
                          <span className="block text-sm text-muted">{tabLabel(t)}</span>
                        </span>
                      </li>
                    )),
                  )}
                </ul>
              </Card>
            )}

            <div className="flex items-center justify-between gap-4 pt-1">
              <p className="text-sm text-muted">{settled ? "Everything is paid. Close the table when the guests leave." : "The table closes by itself once every tab is paid."}</p>
              <Button variant="secondary" className="min-h-11 text-sm font-semibold" disabled={!settled || pending} onClick={() => run(() => closeTable({ tableId: table.id }), onClose)}>
                Close table
              </Button>
            </div>
          </>
        )}
      </div>

      {turnDown && <TurnDownDialog order={turnDown} tableNumber={table.number} guest={opener} onClose={() => setTurnDown(null)} />}
      {voidLine && <VoidRequestDialog me={me} line={voidLine.line} tab={voidLine.tab} tableNumber={table.number} onClose={() => setVoidLine(null)} />}
    </>
  );
}

/** Green banner: what's ready at the bar or kitchen, with Served (it keeps chiming until then). */
function ReadyBanner({ ready, busy, onServed }: { ready: { l: FloorLine; t: FloorTab }[]; busy: boolean; onServed: () => void }) {
  const names = ready.map(({ l }) => (l.quantity > 1 ? `${l.quantity} × ${l.name}` : l.name));
  const what = names.length === 1 ? `${names[0]} is` : `${names.slice(0, -1).join(", ")} and ${names.at(-1)} are`;
  const stations = new Set(ready.map(({ l }) => l.station));
  const where = stations.size > 1 ? "ready" : stations.has("bar") ? "ready at the bar" : "ready in the kitchen";
  const forWho = [...new Set(ready.map(({ l, t }) => (t.type === "private" ? (t.guests[0] ?? l.placedBy) : l.placedBy)))].join(", ");
  return (
    <section className="flex items-center gap-3 rounded-2xl border border-[#3c5b45] bg-[#101a13] px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {what} {where}
        </p>
        <p className="text-sm text-muted">For {forWho} · chimes every 30 s until served</p>
      </div>
      <ActionButton primary className="min-h-11" disabled={busy} onClick={onServed}>
        Served
      </ActionButton>
    </section>
  );
}

type LinesProps = {
  tabs: FloorTab[];
  menuFor: string | null;
  setMenuFor: (id: string | null) => void;
  busy: boolean;
  onServe: (l: FloorLine) => void;
  onVoid: (l: FloorLine, tab: FloorTab) => void;
  onTurnDown: () => void;
};

/** Every line on the chosen bills, oldest first: name and quantity, who and which bill, its state, price and •••. */
function Lines({ tabs, menuFor, setMenuFor, busy, onServe, onVoid, onTurnDown }: LinesProps) {
  const rows = tabs
    .flatMap((t) => t.orders.filter((o) => o.status !== "cancelled").map((o) => ({ o, t })))
    .sort((a, b) => a.o.createdAt.localeCompare(b.o.createdAt))
    .flatMap(({ o, t }) => o.lines.filter((l) => l.status !== "removed").map((l) => ({ l, o, t })));
  if (rows.length === 0) return <p className="py-4 text-sm text-muted">Nothing ordered yet.</p>;

  return (
    <ul>
      {rows.map(({ l, o, t }) => {
        const awaiting = o.status === "awaiting_confirmation";
        const turnedDown = o.status === "rejected";
        const state = turnedDown ? { label: "Turned down", tone: "bad" as const } : lineState(l, awaiting);
        const gone = !live(l) || turnedDown;
        const voidable = !awaiting && !turnedDown && live(l) && !l.voidPending;
        return (
          <li key={l.id} className="flex items-center gap-3 border-b border-[#1f1d19] py-3">
            <div className={cn("min-w-0 flex-1", gone && "opacity-50")}>
              <p className={cn("text-sm font-semibold", gone && "line-through")}>
                {l.name} <span className="text-muted">×{l.quantity}</span>
              </p>
              {l.options.length > 0 && <p className="text-sm text-muted">{l.options.join(" · ")}</p>}
              {l.notes && <p className="text-sm text-[#f2b65a]">Note: {l.notes}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="text-sm text-muted">
                  {l.placedBy} · {tabLabel(t)}
                </span>
                <StatePill {...state} />
              </div>
            </div>
            <span className={cn("tnum shrink-0 text-sm font-semibold", gone && "text-muted line-through")}>{formatNaira(l.unitPriceKobo * l.quantity)}</span>
            <div className="relative shrink-0">
              <button
                type="button"
                aria-label={`More for ${l.name}`}
                aria-expanded={menuFor === l.id}
                onClick={() => setMenuFor(menuFor === l.id ? null : l.id)}
                className="flex size-10 items-center justify-center rounded-xl bg-overlay text-fg active:opacity-75"
              >
                <IconMore className="size-5" />
              </button>
              {menuFor === l.id && (
                <>
                  <button type="button" aria-label="Close menu" className="fixed inset-0 z-20 cursor-default" onClick={() => setMenuFor(null)} />
                  <div role="menu" className="absolute right-0 top-full z-30 mt-1.5 flex w-64 flex-col gap-1 rounded-xl border border-line bg-raised p-1.5 shadow-2xl">
                    {l.status === "ready" && !awaiting && (
                      <MenuItem disabled={busy} onClick={() => (setMenuFor(null), onServe(l))}>
                        Mark served
                      </MenuItem>
                    )}
                    {voidable && <MenuItem onClick={() => (setMenuFor(null), onVoid(l, t))}>Request void</MenuItem>}
                    {awaiting && <MenuItem onClick={() => (setMenuFor(null), onTurnDown())}>Turn down the order</MenuItem>}
                    {awaiting && <p className="px-3 pb-2 pt-1 text-sm text-muted">Nothing is with the bar yet. To change it, turn the order down with a note, or the guest removes it on their phone.</p>}
                    {l.voidPending && <p className="px-3 py-2 text-sm text-muted">A void is waiting for the manager.</p>}
                    {gone && <p className="px-3 py-2 text-sm text-muted">This item is off the bill.</p>}
                  </div>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function MenuItem(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" role="menuitem" className="min-h-11 rounded-lg px-3 text-left text-sm font-semibold hover:bg-overlay active:opacity-75 disabled:opacity-50" {...props} />;
}

/** One bill: the breakdown, what's been paid, and Take payment once everything on it is served. */
function BillCard({ tab, titled, onPay }: { tab: FloorTab; titled: boolean; onPay: () => void }) {
  const onBill = tab.orders.filter((o) => o.status === "sent" || o.status === "completed").flatMap((o) => o.lines.filter(live));
  const waiting = tab.orders.some((o) => o.status === "awaiting_confirmation");
  const toServe = onBill.filter((l) => l.status !== "served" && l.status !== "collected").length;
  const ok = canPay(tab);

  return (
    <Card className="p-[18px]">
      {(titled || tab.billRequested) && (
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">{tabLabel(tab)}</h2>
          {tab.billRequested && tab.balanceKobo > 0 && <Pill tone="warn" className="h-[26px] text-[13px]">Bill requested</Pill>}
        </div>
      )}
      <Breakdown tab={tab} />
      {tab.paidKobo > 0 && (
        <div className="tnum mt-2 flex flex-col gap-[7px] text-sm">
          {tab.payments.map((p) => (
            <Row key={p.id} label={`Paid · POS ${p.reference}`} value={`− ${formatNaira(p.amountKobo)}`} />
          ))}
          <Row label="Left to pay" value={formatNaira(Math.max(0, tab.balanceKobo))} strong />
        </div>
      )}
      {tab.splitAmounts && tab.balanceKobo > 0 && <p className="tnum mt-2 text-sm text-muted">Split equally: collect {describeSplit(tab.splitAmounts, tab.splitPaidCount + 1)}.</p>}

      {onBill.length > 0 && tab.balanceKobo > 0 && (
        <>
          {!ok && (
            <p className="mt-3.5 rounded-xl bg-raised px-3.5 py-3 text-sm text-muted">
              {waiting ? "Payment opens once you confirm the first order." : `Payment opens once everything is served. ${plural(toServe, "item")} still to serve.`}
            </p>
          )}
          <ActionButton primary className="mt-3 w-full" disabled={!ok} onClick={onPay}>
            Take payment
          </ActionButton>
        </>
      )}
      {tab.totalKobo > 0 && tab.balanceKobo <= 0 && <p className="mt-3.5 rounded-xl bg-[#12291c] px-3.5 py-3 text-sm text-[#7fd3a0]">Paid in full.</p>}
    </Card>
  );
}
