"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/staff/modal";
import { Pill, type PillTone } from "@/components/ui/pill";
import { useRun } from "@/components/staff/use-run";
import type { StockItem, StockState } from "@/lib/data/staff";
import { cn } from "@/lib/cn";
import { addStock, setLowStock } from "../actions";

const STATE: Record<StockState, { label: string; tone: PillTone }> = {
  out: { label: "Sold out", tone: "bad" },
  low: { label: "Low", tone: "warn" },
  ok: { label: "In stock", tone: "ok" },
};
const UNIT: Record<StockItem["unit"], string> = { ml: "ml", g: "g", piece: "pcs" };
const fmt = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
const when = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Lagos", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const REASON: Record<string, string> = { delivery: "Delivery", recount: "Recount", order: "Order", void: "Void" };

type Filter = "all" | "low";
type Editing = { item: StockItem; kind: "stock" | "level" } | null;

/** W-09 / W-10: every ingredient's count, low and sold out first; add a delivery or a recount, and set the low level. */
export function StockScreen({ items, onChanged }: { items: StockItem[] | null | undefined; onChanged: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Editing>(null);

  if (items === undefined) {
    return (
      <Section title="Stock">
        <p className="text-muted">Loading stock…</p>
      </Section>
    );
  }

  if (items === null) {
    return (
      <Section title="Stock">
        <p className="max-w-xl text-muted">Stock isn&apos;t set up on this database yet. Apply the 20 Dec inventory migration, then load the sample stock.</p>
      </Section>
    );
  }

  const needs = items.filter((i) => i.state !== "ok").length;
  const q = query.trim().toLowerCase();
  const shown = items.filter((i) => (filter === "all" || i.state !== "ok") && (!q || i.name.toLowerCase().includes(q)));

  return (
    <Section title="Stock">
      <div className="flex flex-wrap items-center gap-2.5">
        <Chip on={filter === "all"} onClick={() => setFilter("all")}>
          All ({items.length})
        </Chip>
        <Chip on={filter === "low"} onClick={() => setFilter("low")}>
          Low or sold out ({needs})
        </Chip>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find an ingredient"
          aria-label="Find an ingredient"
          className="ml-auto h-11 w-56 rounded-xl border border-line bg-raised px-3.5 text-[15px] font-medium outline-none placeholder:text-faint focus:border-gold/60"
        />
      </div>

      {shown.length === 0 ? (
        <p className="mt-8 text-muted">{items.length === 0 ? "No ingredients yet. Our team adds them with the recipes." : "Nothing matches."}</p>
      ) : (
        <ul className="mt-5 grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(17rem,1fr))]">
          {shown.map((i) => (
            <li key={i.id} className={cn("flex flex-col rounded-2xl border bg-surface p-4", i.state === "ok" ? "border-line" : "border-[#5c4726]")}>
              <div className="flex items-start gap-3">
                <h3 className="min-w-0 flex-1 text-lg font-semibold leading-tight">{i.name}</h3>
                <Pill tone={STATE[i.state].tone}>{STATE[i.state].label}</Pill>
              </div>
              <p className="tnum mt-2 text-3xl font-semibold tracking-tight">
                {fmt(i.stock)} <span className="text-base font-medium text-muted">{UNIT[i.unit]}</span>
              </p>
              <p className="tnum mt-1 text-sm text-muted">{i.lowAt === null ? "No low-stock level" : `Low at ${fmt(i.lowAt)} ${UNIT[i.unit]}`}</p>
              <p className="mt-0.5 min-h-5 text-sm text-faint">{i.last && `${REASON[i.last.reason] ?? i.last.reason}${i.last.by ? ` by ${i.last.by}` : ""} · ${when.format(new Date(i.last.at))}`}</p>
              <div className="mt-3 flex gap-2">
                <Button size="sm" block onClick={() => setEditing({ item: i, kind: "stock" })}>
                  Add stock
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing({ item: i, kind: "level" })}>
                  Low level
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing?.kind === "stock" && <AddStockDialog item={editing.item} onClose={() => setEditing(null)} onSaved={onChanged} />}
      {editing?.kind === "level" && <LowLevelDialog item={editing.item} onClose={() => setEditing(null)} onSaved={onChanged} />}
    </Section>
  );
}

/** A page of the waiter tablet: the serif title, then its content. */
/** A waiter page (v2): serif title, an optional line under it, then the content. */
export function Section({ title, sub, children }: { title: string; sub?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="px-6 pb-8 pt-[22px]">
      <h1 className="font-display text-[32px] leading-[1.05]">{title}</h1>
      {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
      <div className="mt-[18px]">{children}</div>
    </section>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn("min-h-11 rounded-xl px-3.5 text-sm active:opacity-75", on ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]")}>
      {children}
    </button>
  );
}

function NumberField({ label, value, onChange, unit }: { label: string; value: string; onChange: (v: string) => void; unit: string }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-muted">{label}</span>
      <span className="mt-1.5 flex h-14 items-center rounded-xl border border-transparent bg-raised px-4 focus-within:border-gold/60">
        <input
          autoFocus
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, "").slice(0, 10))}
          className="tnum min-w-0 flex-1 bg-transparent text-2xl font-semibold outline-none"
        />
        <span className="text-muted">{unit}</span>
      </span>
    </label>
  );
}

function AddStockDialog({ item, onClose, onSaved }: { item: StockItem; onClose: () => void; onSaved: () => void }) {
  const { run, pending, error } = useRun();
  const [reason, setReason] = useState<"delivery" | "recount">("delivery");
  const [value, setValue] = useState("");
  const n = Number(value);
  const valid = value !== "" && Number.isFinite(n) && (reason === "recount" ? n >= 0 : n > 0);
  const after = reason === "delivery" ? item.stock + (valid ? n : 0) : valid ? n : item.stock;
  const unit = UNIT[item.unit];

  return (
    <Modal title={`Add stock · ${item.name}`} onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["delivery", "Delivery", "Add to the count"],
            ["recount", "Recount", "Replace the count"],
          ] as const
        ).map(([id, label, hint]) => (
          <button key={id} type="button" aria-pressed={reason === id} onClick={() => setReason(id)} className={cn("rounded-xl px-4 py-3 text-left", reason === id ? "bg-gold text-black" : "bg-raised")}>
            <span className="block font-semibold">{label}</span>
            <span className={cn("text-sm", reason === id ? "text-black/65" : "text-muted")}>{hint}</span>
          </button>
        ))}
      </div>
      <div className="mt-4">
        <NumberField label={reason === "delivery" ? "How much arrived" : "How much is there now"} value={value} onChange={setValue} unit={unit} />
      </div>
      <p className="tnum mt-3 text-sm text-muted">
        Now {fmt(item.stock)} {unit} → after {fmt(after)} {unit}
      </p>
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
        <Button size="lg" block disabled={!valid || pending} onClick={() => run(() => addStock({ ingredientId: item.id, amount: n, reason }), () => {
              onSaved();
              onClose();
            })}>
          {pending ? "Saving…" : reason === "delivery" ? "Add stock" : "Save count"}
        </Button>
      </div>
    </Modal>
  );
}

function LowLevelDialog({ item, onClose, onSaved }: { item: StockItem; onClose: () => void; onSaved: () => void }) {
  const { run, pending, error } = useRun();
  const [value, setValue] = useState(item.lowAt === null ? "" : String(item.lowAt));
  const n = Number(value);
  const valid = value !== "" && Number.isFinite(n) && n >= 0;
  const unit = UNIT[item.unit];

  return (
    <Modal title={`Low-stock level · ${item.name}`} onClose={onClose}>
      <p className="text-sm text-muted">When the count reaches this level, {item.name} shows as low.</p>
      <div className="mt-4">
        <NumberField label="Low at" value={value} onChange={setValue} unit={unit} />
      </div>
      {error && <p className="mt-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
      <div className="mt-5 flex gap-2.5">
        <Button variant="secondary" size="lg" onClick={onClose}>
          Cancel
        </Button>
        {item.lowAt !== null && (
          <Button variant="secondary" size="lg" disabled={pending} onClick={() => run(() => setLowStock({ ingredientId: item.id, level: null }), () => {
              onSaved();
              onClose();
            })}>
            No level
          </Button>
        )}
        <Button size="lg" block disabled={!valid || pending} onClick={() => run(() => setLowStock({ ingredientId: item.id, level: n }), () => {
              onSaved();
              onClose();
            })}>
          {pending ? "Saving…" : "Save level"}
        </Button>
      </div>
    </Modal>
  );
}
