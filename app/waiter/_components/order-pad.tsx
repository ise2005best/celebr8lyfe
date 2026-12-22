"use client";

import { useState } from "react";
import { DrinkBuilder } from "@/components/ordering/drink-builder";
import { cartToOrderLines, useCart } from "@/components/ordering/use-cart";
import { IconMinus, IconPlus, IconSearch } from "@/components/ui/icons";
import { Photo } from "@/components/ui/photo";
import { Pill } from "@/components/ui/pill";
import { useRun } from "@/components/staff/use-run";
import type { FloorTable } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu, MenuItem } from "@/lib/types";
import { placeWaiterOrder } from "../actions";
import { ActionButton, Card, Choice, ErrorNote, Label, PageHeader, fieldClass, tabLabel } from "./ui";

type Shelf = "best" | "build" | string;

/**
 * W-05 (v2 Figma "Order for a guest", 22 Dec): search, the menu's sections as chips, two columns of items with Add or
 * − n +, then the order card: which bill, this order, a note for the bar or kitchen, the subtotal and Send. It goes
 * straight to the bar and kitchen on the chosen tab.
 */
export function OrderForGuest({ table, menu, initialTabId, onBack, onSent }: { table: FloorTable; menu: Menu; initialTabId?: string; onBack: () => void; onSent: () => void }) {
  const cart = useCart();
  const { run, pending, error } = useRun();
  const sections = menu.sections.filter((s) => s.items.length);
  const [shelf, setShelf] = useState<Shelf>(menu.bestSellers.length ? "best" : (sections[0]?.id ?? "build"));
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [tabId, setTabId] = useState<string | undefined>(initialTabId ?? table.tabs.find((t) => t.type === "shared")?.id ?? table.tabs[0]?.id);

  const q = query.trim().toLowerCase();
  const items: MenuItem[] = q
    ? sections.flatMap((s) => s.items).filter((i) => i.name.toLowerCase().includes(q))
    : shelf === "best"
      ? menu.bestSellers
      : (sections.find((s) => s.id === shelf)?.items ?? []);
  const qty = (id: string) => cart.lines.filter((l) => l.menuItemId === id && !l.notes).reduce((s, l) => s + l.quantity, 0);
  const lineFor = (id: string) => cart.lines.find((l) => l.menuItemId === id && !l.notes);
  const stationOf = (menuItemId?: string) => (menuItemId ? (sections.flatMap((s) => s.items).find((i) => i.id === menuItemId)?.station ?? "bar") : "bar");
  const stations = new Set(cart.lines.map((l) => stationOf(l.menuItemId)));
  const where = stations.size > 1 ? "bar and kitchen" : stations.has("kitchen") ? "kitchen" : "bar";
  const add = (i: MenuItem) => cart.add({ menuItemId: i.id, name: i.name, unitPriceKobo: i.priceKobo, quantity: 1, photo: i.photo });

  const send = () =>
    run(
      () =>
        placeWaiterOrder({
          tableId: table.id,
          tabId,
          lines: cartToOrderLines(cart.lines).map((l) => (note.trim() ? { ...l, notes: [l.notes, note.trim()].filter(Boolean).join(" · ") } : l)),
        }),
      () => {
        cart.clear();
        onSent();
      },
    );

  return (
    <>
      <PageHeader title="Order for a guest" sub={`Table ${table.number} · goes straight to the bar and kitchen`} onBack={onBack} />

      <label className="mt-[18px] flex h-12 items-center gap-2.5 rounded-2xl border border-line bg-surface px-3.5 focus-within:border-gold/60">
        <IconSearch className="size-[18px] shrink-0 text-fg" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search drinks and food" aria-label="Search drinks and food" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#a39e93]" />
      </label>

      {!q && (
        <div className="-mx-6 mt-3 flex gap-2 overflow-x-auto px-6" role="group" aria-label="Menu sections">
          {menu.bestSellers.length > 0 && (
            <Choice on={shelf === "best"} onClick={() => setShelf("best")} className="h-9">
              Best sellers
            </Choice>
          )}
          {sections.map((s) => (
            <Choice key={s.id} on={shelf === s.id} onClick={() => setShelf(s.id)} className="h-9">
              {s.name}
            </Choice>
          ))}
          <Choice on={shelf === "build"} onClick={() => setShelf("build")} className="h-9">
            Create Your Drink
          </Choice>
        </div>
      )}

      <div className="mt-3">
        {shelf === "build" && !q ? (
          <Card className="p-[18px]">
            <DrinkBuilder options={menu.drinkOptions} rules={menu.rules} onAdd={(line) => cart.add(line)} />
          </Card>
        ) : items.length === 0 ? (
          <p className="py-6 text-sm text-muted">{q ? "Nothing on the menu matches." : "Nothing here yet."}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-2.5">
            {items.map((i) => {
              const n = qty(i.id);
              const out = i.soldOut !== null;
              return (
                <li key={i.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                  <Photo photo={i.photo} name={i.name} station={i.station} width={112} className={cn("size-14 shrink-0 rounded-xl", out && "opacity-45")} />
                  <div className={cn("min-w-0 flex-1", out && "opacity-45")}>
                    {i.isStaffPick && <p className="text-sm font-semibold text-gold">Staff pick</p>}
                    <p className="text-sm font-bold leading-snug">{i.name}</p>
                    <p className="tnum text-sm text-muted">{out ? `${i.soldOut} is out tonight` : formatNaira(i.priceKobo)}</p>
                  </div>
                  {out ? (
                    <Pill tone="neutral" dot={false} className="h-[26px] text-[13px]">
                      Sold out
                    </Pill>
                  ) : n > 0 ? (
                    <div className="flex shrink-0 items-center gap-1">
                      <Square label={`Remove one ${i.name}`} onClick={() => lineFor(i.id) && cart.setQuantity(lineFor(i.id)!.key, n - 1)}>
                        <IconMinus className="size-5" />
                      </Square>
                      <span className="tnum w-[22px] text-center text-sm font-bold">{n}</span>
                      <Square label={`Add one ${i.name}`} onClick={() => add(i)}>
                        <IconPlus className="size-5" />
                      </Square>
                    </div>
                  ) : (
                    <button type="button" aria-label={`Add ${i.name}`} onClick={() => add(i)} className="h-10 shrink-0 rounded-xl bg-gold-soft px-[18px] text-sm font-semibold text-gold active:opacity-75">
                      Add
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <Card className="mt-3.5 p-[18px]">
        {table.tabs.length > 1 && (
          <>
            <Label>Put it on</Label>
            <div className="mt-1.5 flex flex-wrap gap-2" role="group" aria-label="Put it on">
              {table.tabs.map((t) => (
                <Choice key={t.id} on={tabId === t.id} onClick={() => setTabId(t.id)}>
                  {tabLabel(t)}
                </Choice>
              ))}
            </div>
          </>
        )}
        <h2 className={cn("text-sm font-bold", table.tabs.length > 1 && "mt-4")}>This order</h2>
        {cart.lines.length === 0 ? (
          <p className="border-b border-[#1f1d19] py-2.5 text-sm text-muted">Tap Add on an item.</p>
        ) : (
          <ul>
            {cart.lines.map((l) => (
              <li key={l.key} className="flex items-center justify-between gap-3 border-b border-[#1f1d19] py-2.5 text-sm">
                <span className="min-w-0">
                  {l.name} <span className="text-muted">×{l.quantity}</span>
                  {l.detail && <span className="block text-muted">{l.detail}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="tnum">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
                  {!l.menuItemId && (
                    <button type="button" onClick={() => cart.setQuantity(l.key, 0)} className="min-h-10 px-1 font-semibold text-gold">
                      Remove
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <label className="mt-3 block">
          <Label>Note for the {where}</Label>
          <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder="e.g. no ice" className={cn(fieldClass, "mt-1.5 h-12")} />
        </label>
        <div className="tnum mt-4 flex justify-between text-sm font-bold">
          <span>Subtotal</span>
          <span>{formatNaira(cart.totalKobo)}</span>
        </div>
        {error && (
          <div className="mt-3">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
        <ActionButton primary className="mt-3 w-full" disabled={cart.count === 0 || pending} onClick={send}>
          {pending ? "Sending…" : `Send to ${where}`}
        </ActionButton>
      </Card>
    </>
  );
}

function Square({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex size-10 items-center justify-center rounded-xl bg-overlay text-fg active:opacity-75">
      {children}
    </button>
  );
}
