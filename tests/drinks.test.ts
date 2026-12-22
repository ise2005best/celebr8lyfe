import { describe, expect, it } from "vitest";
import { blockers, checkDrink, drinkPrice, toggleOption, type RulePair } from "@/lib/drinks";
import type { DrinkOption } from "@/lib/types";

const o = (id: string, type: DrinkOption["type"], priceKobo: number): DrinkOption => ({ id, type, name: id, priceKobo, color: "#fff", soldOut: null });
const options = [o("vodka", "base", 300000), o("gin", "base", 300000), o("lime", "flavour", 50000), o("cream", "flavour", 80000), o("shot", "add_on", 150000)];
const rules: RulePair[] = [["lime", "cream"]];

describe("Create Your Drink rules", () => {
  it("blocks a pair both ways", () => {
    expect(blockers("cream", ["vodka", "lime"], rules)).toEqual(["lime"]);
    expect(blockers("lime", ["vodka", "cream"], rules)).toEqual(["cream"]);
    expect(blockers("shot", ["vodka", "lime"], rules)).toEqual([]);
  });
  it("won't add a blocked option", () => {
    expect(toggleOption(["vodka", "lime"], options[3], options, rules)).toEqual(["vodka", "lime"]);
  });
  it("swaps the base instead of adding a second", () => {
    expect(toggleOption(["vodka", "lime"], options[1], options, rules)).toEqual(["lime", "gin"]);
  });
  it("needs exactly one base and no blocked pair", () => {
    expect(checkDrink(["lime"], options, rules)).toMatchObject({ ok: false, reason: "no_base" });
    expect(checkDrink(["vodka", "gin"], options, rules)).toMatchObject({ ok: false, reason: "two_bases" });
    expect(checkDrink(["vodka", "lime", "cream"], options, rules)).toMatchObject({ ok: false, reason: "blocked", detail: "lime + cream" });
    expect(checkDrink(["vodka", "lime", "shot"], options, rules)).toEqual({ ok: true });
  });
  it("prices the drink from its options", () => {
    expect(drinkPrice(["vodka", "lime", "shot"], options)).toBe(500000);
  });
});
