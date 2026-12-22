// Create Your Drink rules, shared by the kiosk and table builders. The server checks them again on send.
import type { CartLine, DrinkOption, Menu } from "@/lib/types";

export type RulePair = [string, string];

/** Options already chosen that block `optionId` (rules apply both ways). */
export function blockers(optionId: string, selected: string[], rules: RulePair[]): string[] {
  const out: string[] = [];
  for (const [a, b] of rules) {
    if (a === optionId && selected.includes(b)) out.push(b);
    if (b === optionId && selected.includes(a)) out.push(a);
  }
  return out;
}

export type DrinkCheck = { ok: true } | { ok: false; reason: "no_base" | "two_bases" | "blocked"; detail?: string };

/** Validates a full selection: exactly one base and no blocked pair. */
export function checkDrink(selected: string[], options: DrinkOption[], rules: RulePair[]): DrinkCheck {
  const chosen = options.filter((o) => selected.includes(o.id));
  const bases = chosen.filter((o) => o.type === "base");
  if (bases.length === 0) return { ok: false, reason: "no_base" };
  if (bases.length > 1) return { ok: false, reason: "two_bases" };
  for (const [a, b] of rules) {
    if (selected.includes(a) && selected.includes(b)) {
      const names = [a, b].map((id) => options.find((o) => o.id === id)?.name ?? "?");
      return { ok: false, reason: "blocked", detail: names.join(" + ") };
    }
  }
  return { ok: true };
}

export function drinkPrice(selected: string[], options: DrinkOption[]): number {
  return options.filter((o) => selected.includes(o.id)).reduce((sum, o) => sum + o.priceKobo, 0);
}

/** Toggling an option: picking a base replaces the previous base; blocked options can't be added. */
export function toggleOption(selected: string[], option: DrinkOption, options: DrinkOption[], rules: RulePair[]): string[] {
  if (selected.includes(option.id)) return selected.filter((id) => id !== option.id);
  if (blockers(option.id, selected, rules).length > 0) return selected;
  if (option.type === "base") {
    const baseIds = new Set(options.filter((o) => o.type === "base").map((o) => o.id));
    return [...selected.filter((id) => !baseIds.has(id)), option.id];
  }
  return [...selected, option.id];
}

/**
 * I-04: what ran out for a cart line, or null: its menu item's missing ingredient, or the first of its Create Your
 * Drink choices that stock can't cover. A line the menu no longer lists isn't flagged here; the server refuses it.
 */
export function soldOutIn(menu: Menu, line: Pick<CartLine, "menuItemId" | "optionIds">): string | null {
  if (line.menuItemId) {
    for (const section of menu.sections) {
      const item = section.items.find((i) => i.id === line.menuItemId);
      if (item) return item.soldOut;
    }
    return null;
  }
  for (const id of line.optionIds ?? []) {
    const option = menu.drinkOptions.find((o) => o.id === id);
    if (option?.soldOut) return option.soldOut;
  }
  return null;
}
