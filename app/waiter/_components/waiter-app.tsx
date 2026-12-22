"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Wordmark } from "@/components/ui/wordmark";
import { PushBanner, stopPushForThisTablet } from "@/components/staff/push-banner";
import { SoundBanner } from "@/components/staff/sound-banner";
import { useChimeOnNew, useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import { staffSignOut } from "@/app/staff-actions";
import type { FloorTable, StockItem, WaiterView } from "@/lib/data/staff";
import { IconBox, IconCard, IconGrid } from "@/components/ui/icons";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import { formatNaira } from "@/lib/money";
import type { Menu } from "@/lib/types";
import { AlertTray, isEarlier } from "./alert-tray";
import { FloorGrid } from "./floor-grid";
import { TablePage } from "./table-page";
import { KioskPayDialog, VoidDecisionDialog } from "./dialogs";
import { Chip, Section, StockScreen } from "./stock-screen";
import { UnpaidKiosk } from "./unpaid-kiosk";
import { loadStock, seatReservation } from "../actions";

/**
 * The Stock page's list and the nav badge's count, fetched by the tablet: on open, when an ingredient changes (the
 * `stock` topic, migration 20261222000400; before it, ingredients ping `menu`), and after this tablet's own edits.
 * `undefined` while the first fetch is under way; `null` when the database has no stock tables yet.
 */
function useStock() {
  const [stock, setStock] = useState<StockItem[] | null | undefined>(undefined);
  const seq = useRef(0);
  const reloadStock = useCallback(() => {
    const mine = ++seq.current;
    loadStock()
      .then((res) => {
        if (res.ok && mine === seq.current) setStock(res.data);
      })
      .catch(() => {}); // offline: the next ping, reconnect or poll fetches again
  }, []);
  useEffect(reloadStock, [reloadStock]);
  useLive(["stock", "menu"], { onChange: reloadStock, livePollMs: 120_000 });
  return { stock, reloadStock };
}

// The 30-second reminder chimes, on or off per tablet (kept across reloads and sign-ins).
const REMINDERS_KEY = "c8_waiter_reminders";
const reminderListeners = new Set<() => void>();
function useReminders() {
  return useSyncExternalStore(
    (onChange) => {
      reminderListeners.add(onChange);
      return () => reminderListeners.delete(onChange);
    },
    () => localStorage.getItem(REMINDERS_KEY) !== "off",
    () => true,
  );
}
function setReminders(on: boolean) {
  localStorage.setItem(REMINDERS_KEY, on ? "on" : "off");
  reminderListeners.forEach((l) => l());
}

export type Me = { id: string; name: string; role: "waiter" | "manager" | "bar" | "kitchen" };
export type PanelIntent = { tableId: string; mode?: "pay" | "order"; tabId?: string };
type View = "tables" | "stock" | "kiosk";

/**
 * The waiter tablet, with the Figma's header (who's serving under the logo) and sidebar (20 Dec): Tables, Stock and
 * Unpaid Kiosk. The alert tray stays beside every page (right in landscape, on top in portrait) until each alert is
 * handled; orders are reached from alerts and the table page, so neither has its own page. A table opens as a page in
 * place of the floor (v2 Figma, 22 Dec), with its own sub-pages: Order for a guest and Take payment.
 */
export function WaiterApp({ me, view, menu }: { me: Me; view: WaiterView; menu: Menu }) {
  const { online } = useLive(["floor", "menu"], { pollMs: 20_000 });
  const { stock, reloadStock } = useStock();
  const [page, setPageState] = useState<View>("tables");
  const [mineOnly, setMineOnly] = useState(me.role !== "manager");
  const [openOnly, setOpenOnly] = useState(false);
  const [panel, setPanel] = useState<PanelIntent | null>(null);
  const [kioskPay, setKioskPay] = useState<string | null>(null);
  const [voidDecision, setVoidDecision] = useState<{ id: string; approve: boolean } | null>(null);
  // Changing page leaves the table that was open.
  const setPage = (v: View) => {
    setPageState(v);
    setPanel(null);
  };
  const openTable = (intent: PanelIntent) => {
    setPageState("tables");
    setPanel(intent);
  };

  // W-11: Seat guests on a reserved table's card.
  const { runFor, isBusy, error: seatError } = useRun();
  const seat = (reservationId: string) => runFor(reservationId, () => seatReservation({ reservationId }));
  const seating = (reservationId: string) => isBusy(reservationId);

  const mine = (t: FloorTable) => t.assignedStaffId === me.id;
  const hasMine = view.tables.some(mine);
  const showMine = mineOnly && hasMine;
  // My tables also shows tables nobody serves that a booking holds: their party is every waiter's to seat.
  const shown = (t: FloorTable) => !showMine || mine(t) || (t.assignedStaffId === null && Boolean(t.reservation?.holding));
  const tables = view.tables.filter(shown).filter((t) => !openOnly || t.status !== "free");
  const stockNeeds = (stock ?? []).filter((i) => i.state !== "ok").length;
  const myTableIds = new Set(view.tables.filter(mine).map((t) => t.id));

  // Alerts for me: targeted at me, or at nobody. Void requests are listed separately for the manager. A booking alert
  // targeted at nobody is for a table without a waiter, so every waiter sees it.
  const alerts = view.alerts.filter(
    (a) =>
      !(a.type === "void_request" && a.targetStaffId === null) &&
      (!showMine ||
        a.targetStaffId === me.id ||
        (a.targetStaffId === null && (a.type === "reservation" || !a.tableId || myTableIds.has(a.tableId)))),
  );
  // Alerts that need the waiter chime again every 30 s until handled, unless this tablet turned reminders off (user,
  // 22 Dec): new alerts still chime once. "Being prepared" and bookings are news only: one chime.
  const reminders = useReminders();
  useChimeOnNew([...alerts.filter((a) => !isEarlier(a)).map((a) => a.id), ...view.voids.map((v) => v.id)], "alert", reminders ? 30_000 : undefined);
  useChimeOnNew(alerts.filter(isEarlier).map((a) => a.id), "ticket");

  const navItems = [
    { id: "tables", icon: <IconGrid className="size-6" />, label: "Tables", on: page === "tables", onClick: () => setPage("tables") },
    { id: "stock", icon: <IconBox className="size-6" />, label: "Stock", count: stockNeeds, on: page === "stock", onClick: () => setPage("stock") },
    { id: "kiosk", icon: <IconCard className="size-6" />, label: "Unpaid Kiosk", count: view.unpaidKiosk.length, on: page === "kiosk", onClick: () => setPage("kiosk") },
  ];

  const selected = panel ? view.tables.find((t) => t.id === panel.tableId) ?? null : null;
  const kioskOrder = kioskPay ? view.unpaidKiosk.find((o) => o.orderId === kioskPay) ?? null : null;
  const voidRow = voidDecision ? view.voids.find((v) => v.id === voidDecision.id) ?? null : null;

  return (
    <div className="flex h-dvh flex-col">
      <ConnectionBanner online={online} />
      <SoundBanner what="alerts" />
      <PushBanner />
      <header className="flex items-center gap-5 border-b border-[#1f1d19] px-6 py-3.5">
        <div className="flex items-center gap-3.5">
          <Wordmark
            className="text-[20px]"
            onClick={() => {
              // Back to the floor: close whatever is open.
              setPage("tables");
              setPanel(null);
              setKioskPay(null);
              setVoidDecision(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
          <span className="whitespace-nowrap text-sm leading-tight text-muted">
            Who&apos;s serving:{" "}
            <span aria-label="Serving">
              {me.name}
              {me.role === "manager" && " · Manager"}
            </span>
          </span>
        </div>
        {/* Landscape: the pages are tabs in the header, so the floor and the alerts keep the full width side by side. */}
        <nav aria-label="Waiter pages" className="ml-6 flex gap-2 portrait:hidden">
          {navItems.map((n) => (
            <NavItem key={n.id} {...n} variant="tab" />
          ))}
        </nav>
        <button type="button" onClick={() => stopPushForThisTablet().then(() => staffSignOut("waiter")).then(() => location.reload())} className="ml-auto min-h-11 rounded-xl bg-overlay px-[18px] text-sm font-semibold text-[#e8e4da] active:opacity-75">
          Sign out
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Portrait: a narrow rail down the left side. */}
        <nav aria-label="Waiter pages" className="flex w-[5.75rem] shrink-0 flex-col gap-2 border-r border-[#1f1d19] p-3 landscape:hidden">
          {navItems.map((n) => (
            <NavItem key={n.id} {...n} variant="rail" />
          ))}
        </nav>

        <div className="flex min-h-0 min-w-0 flex-1 portrait:flex-col">
          <aside className="shrink-0 overflow-y-auto border-[#1f1d19] bg-[#0d0d0c] landscape:order-2 landscape:w-[340px] landscape:border-l portrait:max-h-[34dvh] portrait:border-b">
            <AlertTray
              me={me}
              alerts={alerts}
              voids={view.voids}
              onOpenTable={(tableId, mode, tabId) => openTable({ tableId, mode, tabId })}
              onKioskPay={setKioskPay}
              onDecideVoid={(id, approve) => setVoidDecision({ id, approve })}
              reserved={view.tables.filter((t) => shown(t) && t.reservation?.holding)}
              onSeat={seat}
              seating={seating}
              reminders={reminders}
              onToggleReminders={() => setReminders(!reminders)}
            />
          </aside>
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            {page === "tables" && selected && panel && (
              <TablePage key={`${selected.id}-${panel.mode ?? ""}-${panel.tabId ?? ""}`} me={me} table={selected} intent={panel} menu={menu} onClose={() => setPanel(null)} />
            )}
            {page === "tables" && !(selected && panel) && (
              <Section title="Tables" sub={<Today />}>
                {seatError && <p className="mb-3 rounded-xl bg-[#331613] px-3 py-2 text-sm text-[#f28b80]">{seatError}</p>}
                <FloorStats tables={view.tables} needs={alerts.filter((a) => !isEarlier(a)).length + view.voids.length} />
                <div className="flex flex-wrap gap-2" role="group" aria-label="Which tables">
                  {hasMine && (
                    <Chip on={showMine} onClick={() => setMineOnly(true)}>
                      My tables
                    </Chip>
                  )}
                  <Chip on={!showMine} onClick={() => setMineOnly(false)}>
                    All tables
                  </Chip>
                  <Chip on={openOnly} onClick={() => setOpenOnly((o) => !o)}>
                    Open only
                  </Chip>
                </div>
                <div className="mt-4">
                  {tables.length === 0 ? (
                    <p className="text-muted">No open tables{showMine ? " of yours" : ""} right now.</p>
                  ) : (
                    <FloorGrid tables={tables} selectedId={null} onSelect={(id) => openTable({ tableId: id })} onSeat={seat} seating={seating} />
                  )}
                </div>
              </Section>
            )}
            {page === "stock" && <StockScreen items={stock} me={me} onChanged={reloadStock} />}
            {page === "kiosk" && <UnpaidKiosk orders={view.unpaidKiosk} selectedId={kioskPay ?? undefined} onPay={setKioskPay} />}
          </main>
        </div>
      </div>

      {kioskOrder && <KioskPayDialog order={kioskOrder} screen="waiter" onClose={() => setKioskPay(null)} />}
      {voidRow && voidDecision && <VoidDecisionDialog me={me} row={voidRow} approve={voidDecision.approve} onClose={() => setVoidDecision(null)} />}
    </div>
  );
}

/** A page link: a header tab in landscape, a stacked icon and label in the portrait rail. */
function NavItem({ icon, label, on, count, onClick, variant }: { icon: React.ReactNode; label: string; on: boolean; count?: number; onClick: () => void; variant: "tab" | "rail" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={on ? "page" : undefined}
      aria-label={count ? `${label}, ${count}` : label}
      className={cn(
        "relative flex items-center rounded-xl font-semibold active:opacity-75",
        variant === "tab" ? "h-12 gap-2 px-5 text-sm" : "min-h-[4.5rem] flex-col justify-center gap-1 px-1 text-center text-xs leading-tight",
        on ? "bg-gold-soft text-gold" : variant === "tab" ? "bg-surface text-[#bdb7aa]" : "text-[#bdb7aa] hover:bg-surface",
      )}
    >
      {variant === "rail" && <span>{icon}</span>}
      <span>{label}</span>
      {count ? (
        <span className={cn("tnum flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-gold px-1.5 text-sm font-bold text-black", variant === "rail" && "absolute right-1.5 top-1.5 h-5 min-w-5 text-xs")}>{count}</span>
      ) : null}
    </button>
  );
}

/** "Sat 31 Dec · 22:06", Lagos time, under the page title. */
function Today() {
  const now = useNow(30_000);
  if (!now) return null;
  const d = new Date(now);
  const day = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }).format(d);
  return (
    <>
      {day} · {time}
    </>
  );
}

/** The slim line of floor numbers above the tables (v2): tables open, money on the floor, alerts waiting. */
function FloorStats({ tables, needs }: { tables: FloorTable[]; needs: number }) {
  const open = tables.filter((t) => t.status !== "free");
  const onFloor = open.reduce((s, t) => s + Math.max(0, t.balanceKobo), 0);
  const reserved = tables.filter((t) => t.status === "free" && t.reservation?.holding).length;
  const b = "tnum font-bold text-fg";
  return (
    <div className="mb-3.5 flex flex-wrap gap-x-[18px] gap-y-1.5 rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm text-muted" aria-label="Floor summary">
      <span>
        <b className={b}>
          {open.length} of {tables.length}
        </b>{" "}
        tables open
      </span>
      <span>
        <b className={b}>{formatNaira(onFloor)}</b> on the floor
      </span>
      {reserved > 0 && (
        <span>
          <b className={b}>{reserved}</b> reserved
        </span>
      )}
      <span>
        <b className={b}>{needs}</b> need you
      </span>
    </div>
  );
}
