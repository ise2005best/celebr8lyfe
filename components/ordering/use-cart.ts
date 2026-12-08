"use client";

import { useCallback, useMemo, useState } from "react";
import type { CartLine } from "@/lib/types";

let counter = 0;
const nextKey = () => `line-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/** The guest's cart before sending. Prices are for display; the server re-reads names and prices. */
export function useCart() {
  const [lines, setLines] = useState<CartLine[]>([]);

  const add = useCallback((line: Omit<CartLine, "key">) => {
    setLines((current) => {
      // Same plain menu item without a note: bump the quantity instead of adding a second line.
      if (line.menuItemId && !line.notes) {
        const existing = current.find((l) => l.menuItemId === line.menuItemId && !l.notes);
        if (existing) {
          return current.map((l) => (l === existing ? { ...l, quantity: Math.min(50, l.quantity + line.quantity) } : l));
        }
      }
      return [...current, { ...line, key: nextKey() }];
    });
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setLines((current) => (quantity <= 0 ? current.filter((l) => l.key !== key) : current.map((l) => (l.key === key ? { ...l, quantity } : l))));
  }, []);

  const clear = useCallback(() => setLines([]), []);

  const { count, totalKobo } = useMemo(
    () => ({
      count: lines.reduce((s, l) => s + l.quantity, 0),
      totalKobo: lines.reduce((s, l) => s + l.quantity * l.unitPriceKobo, 0),
    }),
    [lines],
  );

  return { lines, add, setQuantity, clear, count, totalKobo };
}

export type Cart = ReturnType<typeof useCart>;

/** The order payload sent to the server: ids and quantities only. */
export function cartToOrderLines(lines: CartLine[]) {
  return lines.map((l) => ({ menuItemId: l.menuItemId, optionIds: l.optionIds, quantity: l.quantity, notes: l.notes }));
}
