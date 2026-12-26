import { describe, it, expect } from "vitest";
import {
  applyFilters,
  bucketKey,
  bucketKeysInRange,
  filterByDateRange,
  getComparisonPeriod,
  getPresetRange,
  isAnalyzableOrder,
  pickGranularity,
} from "@/features/analytics";
import { ordersHref } from "@/components/analytics/drilldown";
import { at, makeOrder } from "../fixtures/analytics-orders";

const NOW = new Date(2026, 11, 25, 15, 30);

describe("getPresetRange", () => {
  it("'today' spans the local calendar day", () => {
    const r = getPresetRange("today", NOW);
    expect(r.from).toEqual(new Date(2026, 11, 25));
    expect(r.to).toEqual(new Date(2026, 11, 25, 23, 59, 59, 999));
  });

  it("'7d' covers seven calendar days including today", () => {
    const r = getPresetRange("7d", NOW);
    expect(r.from).toEqual(new Date(2026, 11, 19));
    expect(bucketKeysInRange(r.from, r.to, "day")).toHaveLength(7);
  });

  it("'12m' covers 365 days", () => {
    const r = getPresetRange("12m", NOW);
    expect(bucketKeysInRange(r.from, r.to, "day")).toHaveLength(365);
  });
});

describe("getComparisonPeriod", () => {
  it("is the equal-length window immediately before the range", () => {
    const from = new Date(2026, 11, 19);
    const to = new Date(2026, 11, 25, 23, 59, 59, 999);
    const prev = getComparisonPeriod(from, to);
    expect(prev.to.getTime()).toBe(from.getTime() - 1);
    expect(prev.to.getTime() - prev.from.getTime()).toBe(to.getTime() - from.getTime());
  });
});

describe("applyFilters", () => {
  const orders = [
    makeOrder({ createdAt: at(2026, 12, 1), city: "Mumbai", serviceType: "instant" }),
    makeOrder({ createdAt: at(2026, 12, 10), city: "Delhi", serviceType: "nextDay" }),
    makeOrder({ createdAt: at(2026, 12, 20), city: "mumbai", serviceType: "nextDay" }),
  ];

  it("returns everything with no filters", () => {
    expect(applyFilters(orders, {})).toHaveLength(3);
  });

  it("matches city case-insensitively", () => {
    expect(applyFilters(orders, { city: "MUMBAI" })).toHaveLength(2);
  });

  it("combines date, city and service filters", () => {
    const r = applyFilters(orders, {
      dateFrom: new Date(2026, 11, 5).toISOString(),
      dateTo: new Date(2026, 11, 31).toISOString(),
      city: "Mumbai",
      serviceType: "nextDay",
    });
    expect(r).toHaveLength(1);
    expect(r[0]?.createdAt).toBe(at(2026, 12, 20));
  });

  it("supports an open-ended start date", () => {
    expect(applyFilters(orders, { dateFrom: new Date(2026, 11, 9).toISOString() })).toHaveLength(2);
  });

  it("returns nothing for an inverted range", () => {
    expect(filterByDateRange(orders, new Date(2026, 11, 31), new Date(2026, 11, 1))).toEqual([]);
  });

  it("drops records analytics cannot use", () => {
    const broken = { ...makeOrder(), updatedAt: "garbage" };
    expect(isAnalyzableOrder(broken)).toBe(false);
    expect(applyFilters([broken], {})).toEqual([]);
  });
});

describe("granularity and buckets", () => {
  it("uses daily buckets up to 31 days, weekly beyond", () => {
    expect(pickGranularity(new Date(2026, 11, 1).toISOString(), new Date(2026, 11, 30).toISOString())).toBe("day");
    expect(pickGranularity(new Date(2026, 8, 1).toISOString(), new Date(2026, 11, 30).toISOString())).toBe("week");
    expect(pickGranularity(undefined, undefined)).toBe("week");
  });

  it("weekly keys snap to Monday, Sunday included", () => {
    expect(bucketKey(new Date(2026, 11, 6), "week")).toBe("2026-11-30"); // Sunday 6 Dec
    expect(bucketKey(new Date(2026, 11, 7), "week")).toBe("2026-12-07"); // Monday 7 Dec
  });

  it("weekly ranges step by seven days", () => {
    expect(bucketKeysInRange(new Date(2026, 11, 2), new Date(2026, 11, 20), "week")).toEqual([
      "2026-11-30",
      "2026-12-07",
      "2026-12-14",
    ]);
  });
});

describe("ordersHref (drill-down)", () => {
  it("carries the analytics slice to the orders list as local calendar dates", () => {
    const href = ordersHref(
      {
        dateFrom: new Date(2026, 11, 1).toISOString(),
        dateTo: new Date(2026, 11, 31, 23, 59, 59, 999).toISOString(),
        city: "Pune",
      },
      { status: "delivered" },
    );
    const url = new URL(href, "http://localhost");
    expect(url.pathname).toBe("/merchant/orders");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      dateFrom: "2026-12-01",
      dateTo: "2026-12-31",
      city: "Pune",
      status: "delivered",
    });
  });

  it("lets the clicked segment override the active filter", () => {
    const href = ordersHref({ serviceType: "instant" }, { serviceType: "nextDay" });
    expect(href).toBe("/merchant/orders?serviceType=nextDay");
  });
});
