"use client";

import { Pill, type PillTone } from "@/components/ui/pill";
import type { FloorTable } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";

const STATUS: Record<FloorTable["status"], string> = { free: "Free", open: "Open", bill_requested: "Bill requested" };

/** What the table's pill says: the most urgent thing on it first. */
function headline(t: FloorTable): { label: string; tone: PillTone; level: "act" | "attention" | "calm" } {
  if (t.awaitingConfirmation > 0) return { label: "Confirm first order", tone: "gold", level: "act" };
  if (t.helpPending) return { label: "Calling you", tone: "warn", level: "attention" };
  if (t.status === "bill_requested") return { label: "Bill requested", tone: "warn", level: "attention" };
  if (t.readyCount > 0) return { label: t.readyCount === 1 ? "Ready to serve" : `${t.readyCount} ready to serve`, tone: "ok", level: "attention" };
  if (t.newOrder) return { label: "New order", tone: "gold", level: "attention" };
  if (t.status === "open") return { label: "Open", tone: "ok", level: "calm" };
  if (t.reservation?.holding) return { label: "Reserved", tone: "neutral", level: "calm" };
  return { label: "Free", tone: "neutral", level: "calm" };
}

const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

/** W-01 (v2, 22 Dec): every table by section, a pill for what it needs, and the one action it's waiting for. */
export function FloorGrid({
  tables,
  selectedId,
  onSelect,
  onSeat,
  seating,
}: {
  tables: FloorTable[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** W-11: seat a reserved table's party. */
  onSeat: (reservationId: string) => void;
  seating: (reservationId: string) => boolean;
}) {
  const sections = [...new Set(tables.map((t) => t.section))];

  return (
    <div className="flex flex-col gap-[22px]">
      {sections.map((section) => {
        const inSection = tables.filter((t) => t.section === section);
        return (
          <section key={section}>
            <div className="mb-2.5 flex items-baseline gap-2.5">
              <h2 className="text-base font-bold">{section}</h2>
              <span className="text-sm text-faint">
                {inSection.length} {inSection.length === 1 ? "table" : "tables"}
              </span>
            </div>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-2.5">
              {inSection.map((t) => {
                const h = headline(t);
                const tabs = t.tabs.length;
                const res = t.reservation;
                // Free and held by a booking: the card shows who's coming, with Seat guests (R-04).
                const reserved = t.status === "free" && res?.holding ? res : null;
                const card = (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelect(t.id)}
                    aria-label={`Table ${t.number}, ${reserved ? `reserved for ${reserved.guestName} at ${time(reserved.startsAt)}` : STATUS[t.status]}`}
                    className={cn(
                      "flex min-h-[164px] w-full flex-col gap-1.5 rounded-2xl border p-3.5 text-left transition active:opacity-80",
                      h.level === "act" ? "border-gold bg-[#17150f]" : h.level === "attention" ? "border-[#5c4726] bg-surface" : "border-line bg-surface",
                      selectedId === t.id && "ring-2 ring-gold",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="tnum font-display text-[30px] leading-none">{t.number}</span>
                      <Pill tone={h.tone}>{h.label}</Pill>
                    </div>
                    {reserved ? (
                      <>
                        <span className="truncate text-sm font-semibold">{reserved.guestName}</span>
                        <span className="text-sm text-muted">
                          {time(reserved.startsAt)} · party of {reserved.partySize}
                        </span>
                      </>
                    ) : t.status === "free" ? (
                      <span className="text-sm text-faint">No tabs open</span>
                    ) : (
                      <>
                        <span className="tnum text-[19px] font-semibold">{formatNaira(Math.max(0, t.balanceKobo))}</span>
                        <span className="text-sm text-muted">
                          {[
                            `${tabs} ${tabs === 1 ? "tab" : "tabs"}`,
                            t.guestCount ? `${t.guestCount} ${t.guestCount === 1 ? "guest" : "guests"}` : "No guests yet",
                            t.openedAt ? time(t.openedAt) : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </>
                    )}
                    {res && !reserved && t.status !== "free" && (
                      <span className="truncate text-sm text-gold">
                        Booked {time(res.startsAt)} · {res.guestName}
                      </span>
                    )}
                    <span className="text-sm text-faint">{t.assignedName ? `${t.assignedName}'s table` : "No waiter"}</span>
                    {reserved && <span className="mt-auto h-10 w-full" aria-hidden />}
                    {((t.status === "free" && !reserved) || h.level === "act") && (
                      <span
                        className={cn(
                          "mt-auto flex h-10 w-full items-center justify-center rounded-xl text-sm font-semibold",
                          h.level === "act" ? "bg-gold text-black" : "bg-gold-soft text-gold",
                        )}
                        aria-hidden
                      >
                        {h.level === "act" ? "Review order" : "Open table"}
                      </span>
                    )}
                  </button>
                );
                if (!reserved) return card;
                return (
                  <div key={t.id} className="relative flex">
                    {card}
                    <button
                      type="button"
                      disabled={seating(reserved.id)}
                      onClick={() => onSeat(reserved.id)}
                      className="absolute inset-x-3.5 bottom-3.5 flex h-10 items-center justify-center rounded-xl bg-gold-soft text-sm font-semibold text-gold active:opacity-75 disabled:opacity-50"
                    >
                      {seating(reserved.id) ? "Seating…" : "Seat guests"}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
