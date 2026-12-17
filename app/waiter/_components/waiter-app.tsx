"use client";

import { useState } from "react";
import { ConnectionBanner } from "@/components/ui/connection-banner";
import { Wordmark } from "@/components/ui/wordmark";
import { PushBanner, stopPushForThisTablet } from "@/components/staff/push-banner";
import { SoundBanner } from "@/components/staff/sound-banner";
import { useChimeOnNew } from "@/components/staff/use-alert-sound";
import { staffSignOut } from "@/app/staff-actions";
import type { FloorTable, WaiterView } from "@/lib/data/staff";
import { useLive } from "@/lib/realtime/use-live";
import { cn } from "@/lib/cn";
import type { Menu } from "@/lib/types";
import { AlertTray } from "./alert-tray";
import { FloorGrid } from "./floor-grid";
import { TablePanel } from "./table-panel";
import { KioskPayDialog, VoidDecisionDialog } from "./dialogs";

export type Me = { id: string; name: string; role: "waiter" | "manager" | "bar" | "kitchen" };
export type PanelIntent = { tableId: string; mode?: "pay" | "order"; tabId?: string };

/** The waiter's floor: tables coloured by status, and an alert tray that stays until each alert is handled. */
export function WaiterApp({ me, view, menu }: { me: Me; view: WaiterView; menu: Menu }) {
  const { online } = useLive(["floor"], { pollMs: 20_000 });
  const [mineOnly, setMineOnly] = useState(me.role !== "manager");
  const [panel, setPanel] = useState<PanelIntent | null>(null);
  const [kioskPay, setKioskPay] = useState<string | null>(null);
  const [voidDecision, setVoidDecision] = useState<{ id: string; approve: boolean } | null>(null);

  const mine = (t: FloorTable) => t.assignedStaffId === me.id;
  const hasMine = view.tables.some(mine);
  const showMine = mineOnly && hasMine;
  const tables = showMine ? view.tables.filter(mine) : view.tables;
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

  const selected = panel ? view.tables.find((t) => t.id === panel.tableId) ?? null : null;
  const kioskOrder = kioskPay ? view.unpaidKiosk.find((o) => o.orderId === kioskPay) ?? null : null;
  const voidRow = voidDecision ? view.voids.find((v) => v.id === voidDecision.id) ?? null : null;

  return (
    <div className="flex h-dvh flex-col">
      <ConnectionBanner online={online} />
      <SoundBanner what="alerts" />
      <PushBanner />
      <header className="flex items-center gap-4 border-b border-line px-5 py-3">
        <Wordmark
          className="text-[24px]"
          onClick={() => {
            // Back to the floor: close whatever is open.
            setPanel(null);
            setKioskPay(null);
            setVoidDecision(null);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
        <div className="flex rounded-xl bg-raised p-1" role="group" aria-label="Which tables">
          {hasMine && (
            <button
              type="button"
              onClick={() => setMineOnly(true)}
              aria-pressed={showMine}
              className={cn("min-h-10 rounded-lg px-4 text-sm font-medium", showMine ? "bg-gold text-black" : "text-muted")}
            >
              My tables
            </button>
          )}
          <button
            type="button"
            onClick={() => setMineOnly(false)}
            aria-pressed={!showMine}
            className={cn("min-h-10 rounded-lg px-4 text-sm font-medium", !showMine ? "bg-gold text-black" : "text-muted")}
          >
            All tables
          </button>
        </div>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted">
            {me.name} · {me.role === "manager" ? "Manager" : "Waiter"}
          </span>
          <button type="button" onClick={() => stopPushForThisTablet().then(() => staffSignOut("waiter")).then(() => location.reload())} className="min-h-11 rounded-lg bg-raised px-4 text-sm font-medium">
            Sign out
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 portrait:flex-col">
        <aside className="shrink-0 overflow-y-auto border-line bg-surface landscape:order-2 landscape:w-[23rem] landscape:border-l portrait:max-h-[36dvh] portrait:border-b">
          <AlertTray
            me={me}
            alerts={alerts}
            voids={view.voids}
            onOpenTable={(tableId, mode, tabId) => setPanel({ tableId, mode, tabId })}
            onKioskPay={setKioskPay}
            onDecideVoid={(id, approve) => setVoidDecision({ id, approve })}
          />
        </aside>
        <main className="min-h-0 flex-1 overflow-y-auto p-5">
          <FloorGrid tables={tables} selectedId={panel?.tableId ?? null} onSelect={(id) => setPanel({ tableId: id })} />
        </main>
      </div>

      {selected && panel && <TablePanel key={`${selected.id}-${panel.mode ?? ""}-${panel.tabId ?? ""}`} table={selected} intent={panel} menu={menu} onClose={() => setPanel(null)} />}
      {kioskOrder && <KioskPayDialog order={kioskOrder} screen="waiter" onClose={() => setKioskPay(null)} />}
      {voidRow && voidDecision && <VoidDecisionDialog me={me} row={voidRow} approve={voidDecision.approve} onClose={() => setVoidDecision(null)} />}
    </div>
  );
}
