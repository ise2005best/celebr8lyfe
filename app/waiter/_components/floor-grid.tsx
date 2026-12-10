"use client";

import { useNow } from "@/components/staff/use-alert-sound";
import { since } from "@/components/staff/format";
import type { FloorTable } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

const STATUS: Record<FloorTable["status"], { label: string; dot: string; ring: string }> = {
  free: { label: "Free", dot: "bg-subtle", ring: "ring-line" },
  open: { label: "Open", dot: "bg-ok", ring: "ring-ok/45" },
  bill_requested: { label: "Bill requested", dot: "bg-warn", ring: "ring-warn" },
};

/** W-01: every table by section, coloured by status, with what needs the waiter on it. */
export function FloorGrid({ tables, selectedId, onSelect }: { tables: FloorTable[]; selectedId: string | null; onSelect: (id: string) => void }) {
  const now = useNow(30_000);
  const sections = [...new Set(tables.map((t) => t.section))];

  return (
    <div className="flex flex-col gap-7">
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted" aria-label="Legend">
        {Object.values(STATUS).map((s) => (
          <span key={s.label} className="flex items-center gap-2">
            <span className={cn("h-2.5 w-2.5 rounded-full", s.dot)} /> {s.label}
          </span>
        ))}
      </div>
      {sections.map((section) => (
        <section key={section}>
          <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-subtle">{section}</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3">
            {tables
              .filter((t) => t.section === section)
              .map((t) => {
                const s = STATUS[t.status];
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelect(t.id)}
                    aria-label={`Table ${t.number}, ${s.label}`}
                    className={cn(
                      "flex min-h-[9.5rem] flex-col rounded-xl p-4 text-left ring-2 transition active:opacity-80",
                      t.status === "free" ? "bg-surface" : "bg-raised",
                      selectedId === t.id ? "ring-gold" : s.ring,
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="tnum text-3xl font-semibold leading-none tracking-tight">{t.number}</span>
                      <span className="flex items-center gap-1.5 text-xs text-muted">
                        <span className={cn("h-2 w-2 rounded-full", s.dot)} />
                        {s.label}
                      </span>
                    </div>
                    {t.status === "free" ? (
                      <span className="mt-auto text-sm text-subtle">{t.assignedName ?? "Unassigned"}</span>
                    ) : (
                      <>
                        <span className="tnum mt-3 text-lg font-semibold">{formatNaira(Math.max(0, t.balanceKobo))}</span>
                        <span className="text-xs text-muted">
                          {t.guestCount ? `${t.guestCount} guest${t.guestCount === 1 ? "" : "s"}` : "No guests yet"}
                          {t.openedAt && now ? ` · ${since(t.openedAt, now)}` : ""}
                        </span>
                        <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
                          {t.awaitingConfirmation > 0 && <Badge tone="warn">Confirm order</Badge>}
                          {t.helpPending && <Badge tone="bad">Help</Badge>}
                          {t.newOrder && <Badge tone="gold">New order</Badge>}
                          {t.readyCount > 0 && <Badge tone="ok">{t.readyCount} ready</Badge>}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
          </div>
        </section>
      ))}
    </div>
  );
}

function Badge({ tone, children }: { tone: "ok" | "warn" | "bad" | "gold"; children: React.ReactNode }) {
  const tones = { ok: "bg-ok/15 text-ok", warn: "bg-warn/15 text-warn", bad: "bg-bad/20 text-bad", gold: "bg-gold-soft text-gold" };
  return <span className={cn("rounded-md px-2 py-0.5 text-xs font-semibold", tones[tone])}>{children}</span>;
}
