"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IconSearch } from "@/components/ui/icons";
import { Modal } from "@/components/staff/modal";
import { Pill, type PillTone } from "@/components/ui/pill";
import { useNow } from "@/components/staff/use-alert-sound";
import { useRun } from "@/components/staff/use-run";
import { hhmm } from "@/components/staff/format";
import type { StockItem, StockState } from "@/lib/data/staff";
import type { ActionResult } from "@/lib/errors";
import { cn } from "@/lib/cn";
import { addStock, setLowStock } from "../actions";

const STATE: Record<StockState, { label: string; tone: PillTone }> = {
  out: { label: "Sold out", tone: "bad" },
  low: { label: "Low", tone: "warn" },
  ok: { label: "In stock", tone: "ok" },
};
const fmt = (n: number) => n.toLocaleString("en-NG", { maximumFractionDigits: 2 });
const unitOf = (u: StockItem["unit"], n?: number) => (u === "piece" ? (n === 1 ? "piece" : "pieces") : u);
const amountOf = (n: number, u: StockItem["unit"]) => `${fmt(n)} ${unitOf(u, n)}`;
const firstName = (name: string) => name.split(" ")[0];

/** Under the ingredient's name: its latest change, as the Figma writes it ("Tunde · 21:50 · recount"). */
function lastChange(i: StockItem): string {
  if (!i.last) return "No changes yet";
  const at = hhmm(i.last.at);
  if (i.last.reason === "order") return i.stock <= 0 ? `Order took the last · ${at}` : `Order · ${at}`;
  if (i.last.reason === "void") return `Void put back · ${at}`;
  return [i.last.by && firstName(i.last.by), at, i.last.reason].filter(Boolean).join(" · ");
}

type Filter = "all" | "low" | "out";

/**
 * W-09 / W-10 (v2 Figma "Stock"): every ingredient in one table, sold out and low first, with the screen that uses
 * it. Add opens the Add stock dialog (the Figma's panel, as a modal: user, 22 Dec): a delivery adds to the count, a
 * recount replaces it, and the ingredient's low-stock level is set in the same place.
 */
export function StockScreen({ items, me, onChanged }: { items: StockItem[] | null | undefined; me: { name: string }; onChanged: () => void }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  const editing = items?.find((i) => i.id === editingId) ?? null;

  const intro = "Counted by ingredient. Orders take stock off; deliveries add, recounts replace.";

  if (items === undefined) {
    return (
      <Section title="Stock" sub={intro}>
        <p className="text-muted">Loading stock…</p>
      </Section>
    );
  }
  if (items === null) {
    return (
      <Section title="Stock" sub={intro}>
        <p className="max-w-xl text-muted">Stock isn&apos;t set up on this database yet. Apply the 20 Dec inventory migration, then load the sample stock.</p>
      </Section>
    );
  }

  const low = items.filter((i) => i.state === "low").length;
  const out = items.filter((i) => i.state === "out").length;
  const q = query.trim().toLowerCase();
  const shown = items.filter((i) => (filter === "all" || i.state === filter) && (!q || i.name.toLowerCase().includes(q)));

  return (
    <Section
      title="Stock"
      sub={intro}
      action={
        items.length > 0 && (
          // The most urgent ingredient (the list is sold out first, then low); Add on a row picks another.
          <Button size="sm" className="min-h-11 rounded-xl px-[18px] font-semibold" onClick={() => setEditingId(items[0].id)}>
            Add stock
          </Button>
        )
      }
    >
      <div className="flex gap-2.5">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 focus-within:border-gold/60">
          <IconSearch className="size-[18px] shrink-0 text-fg" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search ingredients"
            aria-label="Search ingredients"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a39e93]"
          />
        </label>
        <div className="flex gap-2" role="group" aria-label="Which ingredients">
          <Chip on={filter === "all"} onClick={() => setFilter("all")}>
            All
          </Chip>
          <Chip on={filter === "low"} onClick={() => setFilter(filter === "low" ? "all" : "low")}>
            Low · {low}
          </Chip>
          <Chip on={filter === "out"} onClick={() => setFilter(filter === "out" ? "all" : "out")}>
            Sold out · {out}
          </Chip>
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface px-2 py-1.5">
        {shown.length === 0 ? (
          <p className="px-3 py-6 text-sm text-muted">{items.length === 0 ? "No ingredients yet. Our team adds them with the recipes." : "Nothing matches."}</p>
        ) : (
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line text-xs font-semibold text-faint">
                <th className="px-3 py-2.5 font-semibold">Ingredient</th>
                <th className="px-3 py-2.5 font-semibold">Screen</th>
                <th className="px-3 py-2.5 font-semibold">In stock</th>
                <th className="px-3 py-2.5 font-semibold">Low at</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5">
                  <span className="sr-only">Add stock</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} className={cn("border-b border-[#1f1d19] last:border-b-0", i.id === editingId && "bg-[#1c1a17]")}>
                  <td className="w-full p-3">
                    <p className="font-bold text-fg">{i.name}</p>
                    <p className="text-[#a39e93]">{lastChange(i)}</p>
                  </td>
                  <td className="whitespace-nowrap p-3">
                    <span className="flex gap-1">
                      {i.stations.length === 0 ? (
                        <span className="text-faint">—</span>
                      ) : (
                        i.stations.map((st) => (
                          <Pill key={st} tone="neutral" dot={false} className="h-[26px] text-[13px]">
                            {st === "bar" ? "Bar" : "Kitchen"}
                          </Pill>
                        ))
                      )}
                    </span>
                  </td>
                  <td className="tnum whitespace-nowrap p-3 font-semibold text-fg">{amountOf(i.stock, i.unit)}</td>
                  <td className="tnum whitespace-nowrap p-3 text-muted">{i.lowAt === null ? "—" : amountOf(i.lowAt, i.unit)}</td>
                  <td className="whitespace-nowrap p-3">
                    <Pill tone={STATE[i.state].tone} className="h-[26px] text-[13px]">
                      {STATE[i.state].label}
                    </Pill>
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      aria-label={`Add stock: ${i.name}`}
                      aria-pressed={i.id === editingId}
                      onClick={() => setEditingId(i.id)}
                      className="min-h-10 rounded-xl bg-gold-soft px-3.5 text-sm font-semibold text-gold active:opacity-75"
                    >
                      Add
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editing && <AddStockDialog key={editing.id} item={editing} me={me} onClose={() => setEditingId(null)} onSaved={onChanged} />}
    </Section>
  );
}

/** A waiter page (v2): serif title, an optional line under it and an action on the right, then the content. */
export function Section({ title, sub, action, children }: { title: string; sub?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="px-6 pb-8 pt-[22px]">
      <div className="flex items-center gap-3.5">
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[32px] leading-[1.05] tracking-[-0.01em]">{title}</h1>
          {sub && <div className="mt-1 text-sm text-muted">{sub}</div>}
        </div>
        {action}
      </div>
      <div className="mt-[18px]">{children}</div>
    </section>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} className={cn("min-h-12 whitespace-nowrap rounded-xl px-3.5 text-sm active:opacity-75", on ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]")}>
      {children}
    </button>
  );
}

/** A number box from the Figma: the value left, the unit right. Read-only boxes show a worked-out figure. */
function Field({ label, value, onChange, unit, placeholder, autoFocus }: { label: string; value: string; onChange?: (v: string) => void; unit: string; placeholder?: string; autoFocus?: boolean }) {
  return (
    <label className="block min-w-0">
      <span className="text-[13px] font-semibold text-[#a39e93]">{label}</span>
      <span className="mt-1.5 flex h-12 items-center rounded-xl border border-line bg-raised px-3.5 focus-within:border-gold/60">
        {onChange ? (
          <input
            autoFocus={autoFocus}
            inputMode="decimal"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, "").slice(0, 10))}
            className="tnum min-w-0 flex-1 bg-transparent text-[15px] font-medium text-fg outline-none placeholder:text-faint"
          />
        ) : (
          <output className="tnum min-w-0 flex-1 truncate text-[15px] font-medium text-fg">{value}</output>
        )}
        <span className="pl-2 text-[15px] font-medium text-muted">{unit}</span>
      </span>
    </label>
  );
}

const parse = (v: string) => (v === "" ? null : Number(v));

function AddStockDialog({ item, me, onClose, onSaved }: { item: StockItem; me: { name: string }; onClose: () => void; onSaved: () => void }) {
  const { run, pending, error } = useRun();
  const now = useNow(30_000);
  const [reason, setReason] = useState<"delivery" | "recount">("delivery");
  const [amount, setAmount] = useState("");
  const [level, setLevel] = useState(item.lowAt === null ? "" : String(item.lowAt));
  const unit = unitOf(item.unit);

  const n = parse(amount);
  const amountOk = n === null || (Number.isFinite(n) && (reason === "recount" ? n >= 0 : n > 0));
  const after = n === null || !amountOk ? null : reason === "delivery" ? item.stock + n : n;
  const lv = parse(level);
  const levelOk = lv === null || (Number.isFinite(lv) && lv >= 0);
  const levelChanged = lv !== item.lowAt;
  const canSave = amountOk && levelOk && (n !== null || levelChanged) && !pending;

  const screens = item.stations.length === 1 ? `The ${item.stations[0]} screen chimes` : "The bar and kitchen screens chime";

  const save = () =>
    run(async (): Promise<ActionResult<null>> => {
      if (n !== null) {
        const res = await addStock({ ingredientId: item.id, amount: n, reason });
        if (!res.ok) return res;
      }
      if (levelChanged) return setLowStock({ ingredientId: item.id, level: lv });
      return { ok: true, data: null };
    }, () => {
      onSaved();
      onClose();
    });

  return (
    <Modal
      title={item.name}
      eyebrow="— Add stock"
      sub={<span className="tnum">{amountOf(item.stock, item.unit)} in stock · {item.lowAt === null ? "no low-stock level" : `low at ${amountOf(item.lowAt, item.unit)}`}</span>}
      onClose={onClose}
      className="max-w-[640px]"
    >
      <p className="text-[13px] font-semibold text-[#a39e93]">This is a</p>
      <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="This is a">
        {(
          [
            ["delivery", "Delivery (adds)"],
            ["recount", "Recount (replaces)"],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={reason === id} onClick={() => setReason(id)} className={cn("h-12 rounded-xl px-3.5 text-sm active:opacity-75", reason === id ? "bg-gold-soft font-semibold text-gold" : "bg-[#1f1d19] font-medium text-[#e8e4da]")}>
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Field autoFocus label={reason === "delivery" ? "Adding" : "Counted now"} value={amount} onChange={setAmount} unit={unit} placeholder="0" />
        {reason === "delivery" ? (
          <Field label="New total" value={fmt(after ?? item.stock)} unit={unit} />
        ) : (
          <Field label="Change" value={after === null ? "—" : `${after - item.stock > 0 ? "+" : after - item.stock < 0 ? "−" : ""}${fmt(Math.abs(after - item.stock))}`} unit={unit} />
        )}
      </div>

      <div className="mt-3">
        <Field label="Low-stock level" value={level} onChange={setLevel} unit={unit} placeholder="None" />
      </div>
      <p className="mt-2 text-sm text-[#a39e93]">
        Units are ml, g or pieces. {screens} when {item.name} drops to this level. Saved as {me.name}
        {now ? `, ${hhmm(new Date(now).toISOString())}` : ""}.
      </p>

      {error && <p className="mt-3 rounded-lg bg-[#331613] px-3 py-2 text-sm text-[#f28b80]">{error}</p>}
      <div className="mt-4 grid grid-cols-[2fr_3fr] gap-2.5">
        <Button variant="secondary" className="min-h-[52px] text-sm font-semibold" onClick={onClose}>
          Cancel
        </Button>
        <Button className="min-h-[52px] text-sm font-semibold" disabled={!canSave} onClick={save}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
    </Modal>
  );
}
