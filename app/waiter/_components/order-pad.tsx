"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import { DrinkBuilder } from "@/components/ordering/drink-builder";
import { cartToOrderLines, useCart } from "@/components/ordering/use-cart";
import { useRun } from "@/components/staff/use-run";
import type { FloorTable } from "@/lib/data/staff";
import { formatNaira } from "@/lib/money";
import { cn } from "@/lib/cn";
import type { Menu } from "@/lib/types";
import { placeWaiterOrder } from "../actions";

/** W-05: order on behalf of guests. It goes straight to the bar and kitchen on the chosen tab. */
export function OrderPad({ table, menu, initialTabId, onSent }: { table: FloorTable; menu: Menu; initialTabId?: string; onSent: () => void }) {
  const cart = useCart();
  const { run, pending, error } = useRun();
  const sections = menu.sections.filter((s) => s.items.length);
  const [section, setSection] = useState<string>(sections[0]?.id ?? "");
  const [building, setBuilding] = useState(false);
  const [tabId, setTabId] = useState<string | undefined>(initialTabId ?? table.tabs.find((t) => t.type === "shared")?.id ?? table.tabs[0]?.id);
  const qty = (id: string) => cart.lines.filter((l) => l.menuItemId === id && !l.notes).reduce((s, l) => s + l.quantity, 0);
  const current = sections.find((s) => s.id === section);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {table.tabs.length > 1 && (
        <div className="flex gap-2 overflow-x-auto border-b border-line px-6 py-3">
          <span className="self-center text-sm text-muted">Bill:</span>
          {table.tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTabId(t.id)}
              aria-pressed={tabId === t.id}
              className={cn("min-h-10 shrink-0 rounded-lg px-3.5 text-sm font-medium", tabId === t.id ? "bg-gold text-black" : "bg-raised text-muted")}
            >
              {t.type === "shared" ? "Table's bill" : `Own tab · ${t.guests[0] ?? "Guest"}`}
            </button>
          ))}
        </div>
      )}

      <div className="flex gap-2 overflow-x-auto border-b border-line px-6 py-3">
        <button
          type="button"
          onClick={() => setBuilding(true)}
          aria-pressed={building}
          className={cn("min-h-10 shrink-0 rounded-lg px-3.5 text-sm font-medium", building ? "bg-gold text-black" : "bg-gold-soft text-gold")}
        >
          Create Your Drink
        </button>
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => {
              setBuilding(false);
              setSection(s.id);
            }}
            aria-pressed={!building && section === s.id}
            className={cn("min-h-10 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-sm font-medium", !building && section === s.id ? "bg-gold text-black" : "bg-raised text-muted")}
          >
            {s.name}
          </button>
        ))}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
        {building ? (
          <DrinkBuilder
            options={menu.drinkOptions}
            rules={menu.rules}
            onAdd={(line) => {
              cart.add(line);
              setBuilding(false);
            }}
          />
        ) : (
          <ul className="grid gap-2 landscape:grid-cols-2">
            {current?.items.map((item) => {
              const n = qty(item.id);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => cart.add({ menuItemId: item.id, name: item.name, unitPriceKobo: item.priceKobo, quantity: 1, photo: item.photo })}
                    aria-label={`Add ${item.name}`}
                    className={cn("flex min-h-16 w-full items-center gap-3 rounded-xl px-4 text-left active:opacity-75", n ? "bg-gold-soft" : "bg-raised")}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium leading-snug">{item.name}</span>
                      <span className="tnum text-sm text-muted">{formatNaira(item.priceKobo)}</span>
                    </span>
                    {n > 0 && <span className="tnum flex h-8 min-w-8 items-center justify-center rounded-lg bg-gold px-2 text-sm font-semibold text-black">{n}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line bg-surface px-6 py-4">
        {cart.lines.length > 0 && (
          <ul className="mb-3 max-h-48 space-y-2 overflow-y-auto">
            {cart.lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{l.name}</span>
                  {l.detail && <span className="block truncate text-sm text-muted">{l.detail}</span>}
                </span>
                <span className="tnum text-sm text-muted">{formatNaira(l.unitPriceKobo * l.quantity)}</span>
                <Stepper value={l.quantity} onChange={(q) => cart.setQuantity(l.key, q)} min={0} label={`${l.name} quantity`} />
              </li>
            ))}
          </ul>
        )}
        {error && <p className="mb-3 rounded-lg bg-bad/15 px-3 py-2 text-sm text-bad">{error}</p>}
        <Button
          size="lg"
          block
          disabled={cart.count === 0 || pending}
          onClick={() => run(() => placeWaiterOrder({ tableId: table.id, tabId, lines: cartToOrderLines(cart.lines) }), () => {
            cart.clear();
            onSent();
          })}
        >
          {pending ? "Sending…" : cart.count ? `Send to bar and kitchen · ${formatNaira(cart.totalKobo)}` : "Tap items to add them"}
        </Button>
      </div>
    </div>
  );
}
