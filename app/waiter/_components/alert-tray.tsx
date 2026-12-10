"use client";

import { Button } from "@/components/ui/button";
import { since } from "@/components/staff/format";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import type { PendingVoid, StaffAlert } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import { acknowledgeAlert, servedFromAlert } from "../actions";
import type { Me } from "./waiter-app";

const KIND: Record<StaffAlert["type"], { title: string; accent: string }> = {
  confirm_order: { title: "Confirm first order", accent: "bg-warn" },
  new_order: { title: "New order", accent: "bg-gold" },
  preparing: { title: "Being prepared", accent: "bg-warn" },
  help: { title: "Help needed", accent: "bg-bad" },
  bill_request: { title: "Bill requested", accent: "bg-warn" },
  ready: { title: "Ready to serve", accent: "bg-ok" },
  unpaid_kiosk: { title: "Pay at the bar", accent: "bg-warn" },
  void_request: { title: "Void declined", accent: "bg-subtle" },
};

type Props = {
  me: Me;
  alerts: StaffAlert[];
  voids: PendingVoid[];
  onOpenTable: (tableId: string, mode?: "pay", tabId?: string) => void;
  onKioskPay: (orderId: string) => void;
  onDecideVoid: (voidId: string, approve: boolean) => void;
};

/** W-03, W-04, W-07, W-08: alerts stay here until someone handles them. */
export function AlertTray({ me, alerts, voids, onOpenTable, onKioskPay, onDecideVoid }: Props) {
  const now = useNow(15_000);
  const { run, pending, error } = useRun();
  const count = alerts.length + voids.length;

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold tracking-tight">Alerts</h2>
        <span className="tnum text-sm text-muted">{count ? `${count} waiting` : "All clear"}</span>
      </div>
      {error && <p className="rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      {count === 0 && <p className="py-6 text-center text-sm text-subtle">New orders, ready items and guests asking for help show up here.</p>}

      <div className="grid gap-3 portrait:grid-cols-2">
        {voids.map((v) => (
          <Card key={v.id} accent="bg-gold" title="Void to approve" time={since(v.requestedAt, now)}>
            <p className="text-sm">
              {v.quantity} × {v.itemName} · <span className="tnum">{formatNaira(v.amountKobo)}</span>
            </p>
            <p className="text-sm text-muted">
              {[v.tableNumber ? `Table ${v.tableNumber}` : null, v.orderNumber ? `#${v.orderNumber}` : null, v.requestedBy].filter(Boolean).join(" · ")}: {v.reason}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button size="sm" variant="secondary" className="bg-white/10 hover:bg-white/15" onClick={() => onDecideVoid(v.id, false)}>
                Decline
              </Button>
              <Button size="sm" onClick={() => onDecideVoid(v.id, true)}>
                {me.role === "manager" ? "Approve" : "Approve (PIN)"}
              </Button>
            </div>
          </Card>
        ))}

        {alerts.map((a) => {
          const kind = KIND[a.type];
          return (
            <Card key={a.id} accent={kind.accent} title={a.tableNumber && a.type !== "unpaid_kiosk" ? `${kind.title} · Table ${a.tableNumber}` : kind.title} time={since(a.createdAt, now)}>
              <p className="text-sm text-muted">{a.message}</p>
              <div className="mt-3 flex gap-2">
                {a.type === "confirm_order" && a.tableId && (
                  <Button size="sm" block onClick={() => onOpenTable(a.tableId!)}>
                    Review order
                  </Button>
                )}
                {a.type === "bill_request" && a.tableId && (
                  <Button size="sm" block onClick={() => onOpenTable(a.tableId!, "pay", a.tabId ?? undefined)}>
                    Take payment
                  </Button>
                )}
                {a.type === "unpaid_kiosk" && a.orderId && (
                  <Button size="sm" block onClick={() => onKioskPay(a.orderId!)}>
                    Mark paid
                  </Button>
                )}
                {a.type === "ready" && a.orderId && (
                  <Button size="sm" variant="ok" block disabled={pending} onClick={() => run(() => servedFromAlert({ alertId: a.id, orderId: a.orderId! }))}>
                    Served
                  </Button>
                )}
                {(a.type === "new_order" || a.type === "preparing") && (
                  <Button size="sm" block disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
                    Got it
                  </Button>
                )}
                {a.type === "help" && (
                  <Button size="sm" block disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
                    On my way
                  </Button>
                )}
                {a.type === "void_request" && (
                  <Button size="sm" variant="secondary" block className="bg-white/10 hover:bg-white/15" disabled={pending} onClick={() => run(() => acknowledgeAlert({ alertId: a.id }))}>
                    OK
                  </Button>
                )}
                {a.tableId && a.type !== "confirm_order" && a.type !== "bill_request" && (
                  <Button size="sm" variant="secondary" className="shrink-0 bg-white/10 hover:bg-white/15" onClick={() => onOpenTable(a.tableId!)}>
                    Open
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function Card({ accent, title, time, children }: { accent: string; title: string; time: string; children: React.ReactNode }) {
  return (
    <article className="relative animate-rise overflow-hidden rounded-xl bg-raised p-4 pl-5">
      <span className={cn("absolute inset-y-0 left-0 w-1.5", accent)} />
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h3 className="font-semibold leading-snug">{title}</h3>
        <span className="tnum shrink-0 text-xs text-subtle">{time}</span>
      </div>
      {children}
    </article>
  );
}
