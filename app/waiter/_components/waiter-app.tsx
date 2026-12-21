"use client";

import { useState } from "react";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Wordmark } from "@/components/ui/wordmark";
import { PushBanner, stopPushForThisTablet } from "@/components/staff/push-banner";
import { SoundBanner } from "@/components/staff/sound-banner";
import { useChimeOnNew } from "@/components/staff/use-alert-sound";
import { staffSignOut } from "@/app/staff-actions";
import type { FloorTable, StockItem, WaiterView } from "@/lib/data/staff";
import { IconBox, IconCard, IconGrid } from "@/components/ui/icons";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import type { Menu } from "@/lib/types";
import { AlertTray } from "./alert-tray";
import { FloorGrid } from "./floor-grid";
import { TablePanel } from "./table-panel";
import { KioskPayDialog, VoidDecisionDialog } from "./dialogs";
import { Chip, Section, StockScreen } from "./stock-screen";
import { UnpaidKiosk } from "./unpaid-kiosk";

export type Me = { id: string; name: string; role: "waiter" | "manager" | "bar" | "kitchen" };
export type PanelIntent = { tableId: string; mode?: "pay" | "order"; tabId?: string };
type View = "tables" | "stock" | "kiosk";

/**
 * The waiter tablet, with the Figma's header (who's serving under the logo) and sidebar (20 Dec): Tables, Stock and
 * Unpaid Kiosk. The alert tray stays beside every page (right in landscape, on top in portrait) until each alert is
 * handled; orders are reached from alerts and the table panel, so neither has its own page.
 */
export function WaiterApp({ me, view, menu, stock }: { me: Me; view: WaiterView; menu: Menu; stock: StockItem[] | null }) {
  // "menu" carries stock changes too (ingredients ping it).
  const { online } = useLive(["floor", "menu"], { pollMs: 20_000 });
  const [page, setPage] = useState<View>("tables");
  const [mineOnly, setMineOnly] = useState(me.role !== "manager");
  const [openOnly, setOpenOnly] = useState(false);
  const [panel, setPanel] = useState<PanelIntent | null>(null);
  const [kioskPay, setKioskPay] = useState<string | null>(null);
  const [voidDecision, setVoidDecision] = useState<{ id: string; approve: boolean } | null>(null);

  const mine = (t: FloorTable) => t.assignedStaffId === me.id;
  const hasMine = view.tables.some(mine);
  const showMine = mineOnly && hasMine;
  const tables = (showMine ? view.tables.filter(mine) : view.tables).filter((t) => !openOnly || t.status !== "free");
  const stockNeeds = (stock ?? []).filter((i) => i.state !== "ok").length;
  const myTableIds = new Set(view.tables.filter(mine).map((t) => t.id));

  // Alerts for me: targeted at me, or at nobody. Void requests are listed separately for the manager.
  const alerts = view.alerts.filter(
    (a) =>
      !(a.type === "void_request" && a.targetStaffId === null) &&
      (!showMine || a.targetStaffId === me.id || (a.targetStaffId === null && (!a.tableId || myTableIds.has(a.tableId)))),
  );
  // Alerts that need the waiter chime again every 30 s until handled. "Being prepared" is news only: one chime.
  useChimeOnNew([...alerts.filter((a) => a.type !== "preparing").map((a) => a.id), ...view.voids.map((v) => v.id)], "alert", 30_000);
  useChimeOnNew(alerts.filter((a) => a.type === "preparing").map((a) => a.id), "ticket");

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
      <header className="flex items-center gap-4 border-b border-line px-5 py-3">
        <div className="flex flex-col items-start">
          <Wordmark
            className="text-[22px]"
            onClick={() => {
              // Back to the floor: close whatever is open.
              setPage("tables");
              setPanel(null);
              setKioskPay(null);
              setVoidDecision(null);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
          <span className="mt-1 text-sm text-muted" aria-label="Serving">
            {me.name}
            {me.role === "manager" && " · Manager"}
          </span>
        </div>
        {/* Landscape: the pages are tabs in the header, so the floor and the alerts keep the full width side by side. */}
        <nav aria-label="Waiter pages" className="ml-4 flex gap-2 portrait:hidden">
          {navItems.map((n) => (
            <NavItem key={n.id} {...n} variant="tab" />
          ))}
        </nav>
        <button type="button" onClick={() => stopPushForThisTablet().then(() => staffSignOut("waiter")).then(() => location.reload())} className="ml-auto min-h-11 rounded-xl bg-raised px-5 text-sm font-medium active:opacity-75">
          Sign out
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        {/* Portrait: a narrow rail down the left side. */}
        <nav aria-label="Waiter pages" className="flex w-[5.75rem] shrink-0 flex-col gap-2 border-r border-line p-3 landscape:hidden">
          {navItems.map((n) => (
            <NavItem key={n.id} {...n} variant="rail" />
          ))}
        </nav>

        <div className="flex min-h-0 flex-1 portrait:flex-col">
          <aside className="shrink-0 overflow-y-auto border-line bg-surface landscape:order-2 landscape:w-[23rem] landscape:border-l portrait:max-h-[34dvh] portrait:border-b">
            <AlertTray
              me={me}
              alerts={alerts}
              voids={view.voids}
              onOpenTable={(tableId, mode, tabId) => setPanel({ tableId, mode, tabId })}
              onKioskPay={setKioskPay}
              onDecideVoid={(id, approve) => setVoidDecision({ id, approve })}
            />
          </aside>
          <main className="min-h-0 flex-1 overflow-y-auto">
            {page === "tables" && (
              <Section title="Tables">
                <div className="flex flex-wrap gap-2.5" role="group" aria-label="Which tables">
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
                <div className="mt-5">
                  {tables.length === 0 ? (
                    <p className="text-muted">No open tables{showMine ? " of yours" : ""} right now.</p>
                  ) : (
                    <FloorGrid tables={tables} selectedId={panel?.tableId ?? null} onSelect={(id) => setPanel({ tableId: id })} />
                  )}
                </div>
              </Section>
            )}
            {page === "stock" && <StockScreen items={stock} />}
            {page === "kiosk" && <UnpaidKiosk orders={view.unpaidKiosk} onPay={setKioskPay} />}
          </main>
        </div>
      </div>

      {selected && panel && <TablePanel key={`${selected.id}-${panel.mode ?? ""}-${panel.tabId ?? ""}`} table={selected} intent={panel} menu={menu} onClose={() => setPanel(null)} />}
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
        "relative flex items-center rounded-xl font-medium active:opacity-75",
        variant === "tab" ? "min-h-11 gap-2 px-4 text-sm" : "min-h-[4.5rem] flex-col justify-center gap-1 px-1 text-center text-xs leading-tight",
        on ? "bg-gold text-black" : variant === "tab" ? "bg-raised text-fg" : "text-fg hover:bg-raised",
      )}
    >
      <span className={variant === "tab" ? "[&>svg]:size-5" : undefined}>{icon}</span>
      <span>{label}</span>
      {count ? (
        <span className={cn("tnum flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-semibold", variant === "rail" && "absolute right-1.5 top-1.5", on ? "bg-black/80 text-gold" : "bg-warn text-black")}>{count}</span>
      ) : null}
    </button>
  );
}
