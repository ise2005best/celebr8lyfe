import { describe, expect, it } from "vitest";
import { describeSplit, formatNaira, kioskServiceCharge, paystackFee, percentOf, remainingShares, splitEqually, tableCharges } from "@/lib/money";

describe("formatNaira", () => {
  it("formats kobo as naira with grouping", () => {
    expect(formatNaira(1_250_000)).toBe("₦12,500");
    expect(formatNaira(0)).toBe("₦0");
    expect(formatNaira(150)).toBe("₦1.50");
  });
});

describe("kioskServiceCharge", () => {
  const nets = (order: number) => order + kioskServiceCharge(order) - paystackFee(order + kioskServiceCharge(order));

  it("always leaves the lounge at least the full order amount", () => {
    for (const naira of [100, 500, 1_000, 2_400, 2_450, 2_500, 3_000, 16_000, 48_500, 100_000, 120_000, 500_000, 2_000_000]) {
      const order = naira * 100;
      expect(nets(order)).toBeGreaterThanOrEqual(order);
    }
  });

  it("is a whole-naira amount, and the smallest one (₦1 less would short the lounge)", () => {
    for (const naira of [1_000, 2_450, 16_000, 48_500, 52_300, 150_000]) {
      const order = naira * 100;
      const charge = kioskServiceCharge(order);
      expect(charge % 100).toBe(0);
      const total = order + charge - 100;
      expect(total - paystackFee(total)).toBeLessThan(order);
    }
  });

  it("applies the ₦100 flat fee once the charged total reaches ₦2,500", () => {
    // ₦16,000 order: (16,000 + 100) / 0.985 = 16,345.18 → ₦346 after rounding up to whole naira
    expect(kioskServiceCharge(1_600_000)).toBe(34_600);
    // Small order under the waiver threshold: 1.5% only (₦15.23 → ₦16).
    expect(kioskServiceCharge(100_000)).toBe(1_600);
  });

  it("caps at ₦2,000 for large orders", () => {
    expect(kioskServiceCharge(50_000_000)).toBe(200_000);
  });

  it("rejects non-positive or fractional amounts", () => {
    expect(() => kioskServiceCharge(0)).toThrow();
    expect(() => kioskServiceCharge(10.5)).toThrow();
  });
});

describe("splitEqually", () => {
  it("gives the remainder to Bill 1, the guest who asked to split", () => {
    expect(splitEqually(1000, 3)).toEqual([334, 333, 333]);
    expect(splitEqually(5_450_000, 2)).toEqual([2_725_000, 2_725_000]);
  });
  it("always adds up to the balance", () => {
    for (let n = 1; n <= 12; n++) {
      const parts = splitEqually(9_999_997, n);
      expect(parts).toHaveLength(n);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(9_999_997);
    }
  });
});

describe("remainingShares", () => {
  it("shares what's left among the payers who haven't paid", () => {
    // ₦15,000 split 3 ways; payer 1 pays ₦5,000: the other two owe ₦5,000 each, not a third of ₦10,000 each.
    expect(remainingShares(1_500_000, 3, 0)).toEqual([500_000, 500_000, 500_000]);
    expect(remainingShares(1_000_000, 3, 1)).toEqual([500_000, 500_000]);
    expect(remainingShares(500_000, 3, 2)).toEqual([500_000]);
  });
  it("puts the remainder on the first payer still to pay", () => {
    expect(remainingShares(1_000_001, 3, 1)).toEqual([500_001, 500_000]);
  });
  it("is null when the bill isn't split or is paid", () => {
    expect(remainingShares(1_000_000, null, 0)).toBeNull();
    expect(remainingShares(1_000_000, 1, 0)).toBeNull();
    expect(remainingShares(0, 3, 3)).toBeNull();
  });
  it("still asks for the balance if more payers paid than the split expected", () => {
    expect(remainingShares(200_000, 2, 3)).toEqual([200_000]);
  });
});

describe("tableCharges", () => {
  it("adds a 10% service fee and 5% consumption tax, both on the subtotal", () => {
    expect(tableCharges(1_600_000)).toEqual({ subtotalKobo: 1_600_000, serviceFeeKobo: 160_000, consumptionTaxKobo: 80_000, totalKobo: 1_840_000 });
    expect(tableCharges(5_400_000).totalKobo).toBe(6_210_000);
  });
  it("is zero for an empty bill", () => {
    expect(tableCharges(0).totalKobo).toBe(0);
  });
  it("rounds half up to the kobo, like the database", () => {
    expect(percentOf(333, 500)).toBe(17);
    expect(percentOf(330, 500)).toBe(17); // 16.5 → 17
    expect(percentOf(329, 500)).toBe(16);
  });
  it("uses the rates stored on the tab", () => {
    expect(tableCharges(1_000_000, 0, 500).totalKobo).toBe(1_050_000);
  });
});

describe("describeSplit", () => {
  it("says what to collect from each payer when the shares are equal", () => {
    expect(describeSplit(splitEqually(3_450_000, 3))).toBe("₦11,500 from each of 3 payers");
  });
  it("names Bill 1 apart when it carries the leftover kobo", () => {
    expect(describeSplit(splitEqually(1_000_000, 3))).toBe("₦3,333.34 from Bill 1, ₦3,333.33 from each of the other 2");
    expect(describeSplit(splitEqually(1_000_001, 2))).toBe("₦5,000.01 from Bill 1, ₦5,000 from the other");
  });
  it("counts from the first unpaid bill once some have paid", () => {
    expect(describeSplit(remainingShares(2_300_000, 3, 1)!, 2)).toBe("₦11,500 from each of 2 still to pay");
    expect(describeSplit(remainingShares(1_150_000, 3, 2)!, 3)).toBe("₦11,500 from the last payer");
  });
});
