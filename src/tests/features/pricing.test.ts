import { describe, it, expect } from "vitest";
import { calculatePrice } from "@/features/orders/pricing";

describe("calculatePrice", () => {
  it("calculates basic instant delivery price", () => {
    const result = calculatePrice({
      serviceType: "instant",
      distanceKm: 3,
      weightGrams: 400,
    });
    // base: 4900, distance: 3 * 1200 = 3600, weight: 0 (under 500g)
    // subtotal: 8500, tax: 1530 (18%), total: 10030
    expect(result.basePaise).toBe(4900);
    expect(result.distancePaise).toBe(3600);
    expect(result.weightSurchargePaise).toBe(0);
    expect(result.codFeePaise).toBe(0);
    expect(result.surgePaise).toBe(0);
    expect(result.taxPaise).toBe(1530);
    expect(result.totalPaise).toBe(10030);
  });

  it("applies weight surcharge for items over 500g", () => {
    const result = calculatePrice({
      serviceType: "instant",
      distanceKm: 2,
      weightGrams: 1200,
    });
    // excess: 700g → ceil(700/500) = 2 units × 500 = 1000
    expect(result.weightSurchargePaise).toBe(1000);
  });

  it("applies COD fee with minimum enforcement", () => {
    const result = calculatePrice({
      serviceType: "instant",
      distanceKm: 2,
      weightGrams: 300,
      codAmountPaise: 10000,
    });
    // 2% of 10000 = 200, minimum is 2000 → 2000
    expect(result.codFeePaise).toBe(2000);
  });

  it("applies COD percentage when above minimum", () => {
    const result = calculatePrice({
      serviceType: "instant",
      distanceKm: 2,
      weightGrams: 300,
      codAmountPaise: 500000,
    });
    // 2% of 500000 = 10000, minimum is 2000 → 10000
    expect(result.codFeePaise).toBe(10000);
  });

  it("applies surge multiplier to base + distance", () => {
    const result = calculatePrice({
      serviceType: "instant",
      distanceKm: 2,
      weightGrams: 300,
      surgeMultiplier: 1.5,
    });
    // base: 4900, distance: 2400, surge: (4900+2400)*0.5 = 3650
    expect(result.surgePaise).toBe(3650);
  });

  it("uses integer paise throughout (no floating point)", () => {
    const result = calculatePrice({
      serviceType: "sameDay",
      distanceKm: 7.5,
      weightGrams: 1100,
    });
    expect(Number.isInteger(result.basePaise)).toBe(true);
    expect(Number.isInteger(result.distancePaise)).toBe(true);
    expect(Number.isInteger(result.taxPaise)).toBe(true);
    expect(Number.isInteger(result.totalPaise)).toBe(true);
  });

  it("calculates next-day delivery pricing", () => {
    const result = calculatePrice({
      serviceType: "nextDay",
      distanceKm: 10,
      weightGrams: 300,
    });
    // base: 2900, distance: 10 * 500 = 5000
    expect(result.basePaise).toBe(2900);
    expect(result.distancePaise).toBe(5000);
  });

  it("COD is excluded for on-demand service", () => {
    const result = calculatePrice({
      serviceType: "onDemand",
      distanceKm: 3,
      weightGrams: 300,
      codAmountPaise: 50000,
    });
    // onDemand has no COD minimum (0), so the check `minimum > 0` fails → codFeePaise = 0
    expect(result.codFeePaise).toBe(0);
  });
});
