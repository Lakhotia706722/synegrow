import { describe, it, expect } from "vitest";
import {
  checkServiceability,
  getAvailableServices,
  calculateDistance,
} from "@/features/orders/serviceability";

describe("calculateDistance", () => {
  it("returns 0 for same point", () => {
    expect(calculateDistance(19.076, 72.877, 19.076, 72.877)).toBe(0);
  });

  it("calculates Mumbai to Delhi (~1,150 km) within 5% accuracy", () => {
    const dist = calculateDistance(19.076, 72.877, 28.704, 77.102);
    expect(dist).toBeGreaterThan(1090);
    expect(dist).toBeLessThan(1210);
  });
});

describe("checkServiceability", () => {
  it("approves instant delivery within same hub zone", () => {
    // Both in Andheri hub zone
    const result = checkServiceability("400069", "400058", "instant", 10);
    expect(result.serviceable).toBe(true);
  });

  it("rejects instant delivery for unknown pincodes", () => {
    const result = checkServiceability("999999", "400058", "instant");
    expect(result.serviceable).toBe(false);
    expect(result.reason).toContain("not in service");
  });

  it("rejects same-day after cutoff hour", () => {
    // Same city Mumbai pincodes
    const result = checkServiceability("400069", "400050", "sameDay", 14);
    expect(result.serviceable).toBe(false);
    expect(result.reason).toContain("1 PM");
  });

  it("approves same-day before cutoff", () => {
    const result = checkServiceability("400069", "400050", "sameDay", 10);
    expect(result.serviceable).toBe(true);
  });

  it("approves next-day for any served pincodes", () => {
    // Mumbai to Delhi
    const result = checkServiceability("400069", "110001", "nextDay");
    expect(result.serviceable).toBe(true);
  });

  it("rejects cross-city instant delivery", () => {
    const result = checkServiceability("400069", "110001", "instant");
    expect(result.serviceable).toBe(false);
  });
});

describe("getAvailableServices", () => {
  it("returns multiple services for same-hub routes", () => {
    const services = getAvailableServices("400069", "400058", 10);
    expect(services).toContain("instant");
    expect(services).toContain("nextDay");
  });

  it("returns empty for unknown pincodes", () => {
    const services = getAvailableServices("999999", "888888");
    expect(services).toHaveLength(0);
  });
});
