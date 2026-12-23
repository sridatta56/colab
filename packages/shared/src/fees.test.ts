import { describe, expect, it } from "vitest";
import { applyBps, computeCheckout, computeMonthlyFee, formatINR, rupeesToPaise } from "./fees";

describe("computeCheckout", () => {
  it("deducts 5% + 18% GST from the institute for a ₹10,000 course", () => {
    const b = computeCheckout(1_000_000, "DEDUCT_FROM_INSTITUTE");
    expect(b.commissionPaise).toBe(50_000); // ₹500
    expect(b.commissionGstPaise).toBe(9_000); // ₹90
    expect(b.studentPaysPaise).toBe(1_000_000); // ₹10,000
    expect(b.institutePayoutPaise).toBe(941_000); // ₹9,410
    expect(b.platformRevenuePaise).toBe(59_000); // ₹590
  });

  it("adds 5% + 18% GST on top for the student for a ₹10,000 course", () => {
    const b = computeCheckout(1_000_000, "ADD_TO_STUDENT");
    expect(b.studentPaysPaise).toBe(1_059_000); // ₹10,590
    expect(b.institutePayoutPaise).toBe(1_000_000); // ₹10,000
    expect(b.platformRevenuePaise).toBe(59_000);
  });

  it("always balances: student pays = institute payout + platform revenue", () => {
    for (const price of [0, 1, 99, 4_999, 99_900, 123_457, 2_500_000]) {
      for (const mode of ["DEDUCT_FROM_INSTITUTE", "ADD_TO_STUDENT"] as const) {
        const b = computeCheckout(price, mode);
        expect(b.studentPaysPaise).toBe(b.institutePayoutPaise + b.platformRevenuePaise);
        expect(b.institutePayoutPaise).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it("applies commission on the price after a coupon", () => {
    const b = computeCheckout(1_000_000, "DEDUCT_FROM_INSTITUTE", undefined, { type: "PERCENT", value: 2000 });
    expect(b.discountPaise).toBe(200_000);
    expect(b.netPricePaise).toBe(800_000);
    expect(b.commissionPaise).toBe(40_000);
    expect(b.commissionGstPaise).toBe(7_200);
  });

  it("never discounts below zero", () => {
    const b = computeCheckout(50_000, "ADD_TO_STUDENT", undefined, { type: "FLAT", value: 90_000 });
    expect(b.netPricePaise).toBe(0);
    expect(b.studentPaysPaise).toBe(0);
  });

  it("rounds half-up to the paisa", () => {
    expect(applyBps(10, 500)).toBe(1); // 0.5 -> 1
    expect(applyBps(9, 500)).toBe(0); // 0.45 -> 0
  });

  it("rejects fractional paise", () => {
    expect(() => computeCheckout(10.5, "ADD_TO_STUDENT")).toThrow();
  });
});

describe("computeMonthlyFee", () => {
  it("is ₹1,000 + ₹180 GST = ₹1,180 by default", () => {
    expect(computeMonthlyFee()).toEqual({ feePaise: 100_000, gstPaise: 18_000, totalPaise: 118_000 });
  });
});

describe("money helpers", () => {
  it("parses rupees", () => {
    expect(rupeesToPaise("1,499.5")).toBe(149_950);
    expect(rupeesToPaise(1000)).toBe(100_000);
    expect(() => rupeesToPaise("12.345")).toThrow();
  });
  it("formats INR", () => {
    expect(formatINR(1_059_000)).toBe("₹10,590");
    expect(formatINR(149_950)).toBe("₹1,499.50");
  });
});
