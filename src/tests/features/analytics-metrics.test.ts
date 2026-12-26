import { describe, it, expect } from "vitest";
import {
  comparisonDelta,
  computeDeliveryPerformance,
  computeGeographicBreakdown,
  computeKPIs,
  computeRevenueBreakdown,
  computeRiderMetrics,
  computeTimeSeries,
  deliveryMinutes,
} from "@/features/analytics";
import { generateSeedData } from "@/lib/mock/seed";
import { addMinutes, at, makeOrder, makeRider, STD_TAX, STD_TOTAL } from "../fixtures/analytics-orders";

function mixedSet() {
  return [
    makeOrder({ status: "delivered", durationMin: 30 }), // on time (instant target 60)
    makeOrder({ status: "delivered", durationMin: 90 }), // late
    makeOrder({ status: "failed" }),
    makeOrder({ status: "rto" }),
    makeOrder({ status: "cancelled" }),
    makeOrder({ status: "inTransit" }),
  ];
}

describe("computeKPIs", () => {
  it("returns zeros, never NaN, for an empty dataset", () => {
    const k = computeKPIs([]);
    for (const [name, value] of Object.entries(k)) {
      if (typeof value === "number") expect(Number.isFinite(value), name).toBe(true);
    }
    expect(k.totalOrders).toBe(0);
    expect(k.deliverySuccessRate).toBe(0);
    expect(k.avgChargePaise).toBe(0);
    expect(k.statusBreakdown).toEqual([]);
  });

  it("computes counts and rates from a known order set", () => {
    const k = computeKPIs(mixedSet());
    expect(k.totalOrders).toBe(6);
    expect(k.resolvedDeliveries).toBe(4);
    expect(k.deliveredOrders).toBe(2);
    expect(k.pendingOrders).toBe(1);
    expect(k.failedOrders).toBe(1);
    expect(k.rtoOrders).toBe(1);
    expect(k.cancelledOrders).toBe(1);
    expect(k.deliverySuccessRate).toBe(50);
    expect(k.onTimeRate).toBe(50);
    expect(k.avgDeliveryMinutes).toBe(60);
    expect(k.cancellationRate).toBe(16.67);
    expect(k.rtoRate).toBe(25);
  });

  it("excludes cancelled orders from success rate and booked charges", () => {
    const k = computeKPIs([makeOrder({ status: "delivered" }), makeOrder({ status: "cancelled" })]);
    expect(k.deliverySuccessRate).toBe(100);
    expect(k.bookedChargesPaise).toBe(STD_TOTAL);
    expect(k.avgChargePaise).toBe(STD_TOTAL);
  });

  it("judges on-time against each service's own target", () => {
    const k = computeKPIs([
      makeOrder({ serviceType: "nextDay", durationMin: 600 }), // within 1440
      makeOrder({ serviceType: "instant", durationMin: 600 }), // beyond 60
    ]);
    expect(k.onTimeRate).toBe(50);
  });

  it("drops records with unparseable dates or missing pricing", () => {
    const bad = { ...makeOrder(), createdAt: "not-a-date" };
    const noPricing = { ...makeOrder(), pricing: undefined } as unknown as ReturnType<typeof makeOrder>;
    const k = computeKPIs([makeOrder(), bad, noPricing]);
    expect(k.totalOrders).toBe(1);
  });

  it("adds comparison deltas against the previous period", () => {
    const k = computeKPIs([makeOrder(), makeOrder()], [makeOrder()]);
    expect(k.comparisons?.totalOrders).toEqual({ current: 2, previous: 1, changePercent: 100 });
  });

  it("reports a null change when the previous period is empty", () => {
    const k = computeKPIs([makeOrder()], []);
    expect(k.comparisons?.totalOrders.changePercent).toBeNull();
    expect(comparisonDelta(0, 0).changePercent).toBeNull();
    expect(comparisonDelta(50, 100).changePercent).toBe(-50);
  });

  it("groups the status breakdown and omits empty statuses", () => {
    const k = computeKPIs(mixedSet());
    expect(k.statusBreakdown.reduce((s, x) => s + x.count, 0)).toBe(6);
    expect(k.statusBreakdown.find((s) => s.status === "created")).toBeUndefined();
  });
});

describe("deliveryMinutes", () => {
  it("never returns a negative duration", () => {
    const o = makeOrder();
    expect(deliveryMinutes({ ...o, deliveredAt: at(2026, 11, 1) })).toBe(0);
  });

  it("measures to deliveredAt, not to the last update", () => {
    const o = makeOrder({ durationMin: 40 });
    expect(deliveryMinutes({ ...o, updatedAt: addMinutes(o.createdAt, 500) })).toBe(40);
  });

  it("leaves delivered orders without a recorded delivery time out of duration and on-time figures", () => {
    const timed = makeOrder({ durationMin: 30 });
    const late = makeOrder({ durationMin: 90 });
    const untimed = { ...makeOrder({ durationMin: 20 }), deliveredAt: undefined };
    const k = computeKPIs([timed, late, untimed]);
    expect(k.deliveredOrders).toBe(3);
    expect(k.avgDeliveryMinutes).toBe(60);
    expect(k.onTimeRate).toBe(50);
    const perf = computeDeliveryPerformance([timed, late, untimed]);
    expect(perf.onTimeCount).toBe(1);
    expect(perf.delayedCount).toBe(1);
  });
});

describe("computeDeliveryPerformance", () => {
  it("breaks performance down by service type", () => {
    const p = computeDeliveryPerformance([
      makeOrder({ serviceType: "instant", status: "delivered", durationMin: 40 }),
      makeOrder({ serviceType: "instant", status: "failed" }),
      makeOrder({ serviceType: "sameDay", status: "delivered", durationMin: 300 }),
    ]);
    const instant = p.byServiceType.find((s) => s.serviceType === "instant")!;
    expect(instant).toMatchObject({ count: 2, resolvedCount: 2, deliveredCount: 1, successRate: 50, onTimeRate: 100 });
    expect(p.byServiceType.find((s) => s.serviceType === "nextDay")!.count).toBe(0);
    expect(p.onTimeCount + p.delayedCount).toBe(p.deliveredCount);
  });

  it("builds a zero-filled outcome trend over the requested range", () => {
    const p = computeDeliveryPerformance(
      [
        makeOrder({ status: "delivered", createdAt: at(2026, 12, 2) }),
        makeOrder({ status: "failed", createdAt: at(2026, 12, 2) }),
        makeOrder({ status: "cancelled", createdAt: at(2026, 12, 4) }),
      ],
      { granularity: "day", from: new Date(2026, 11, 1), to: new Date(2026, 11, 5, 23, 59) },
    );
    expect(p.statusTrend.map((t) => t.timestamp)).toEqual([
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    expect(p.statusTrend[1]).toMatchObject({ delivered: 1, failed: 1 });
    expect(p.statusTrend[3]).toMatchObject({ cancelled: 1 });
  });
});

describe("computeRevenueBreakdown", () => {
  const orders = [
    makeOrder({ status: "delivered", codAmountPaise: 50_000 }),
    makeOrder({ status: "inTransit", codAmountPaise: 20_000 }),
    makeOrder({ status: "failed", codAmountPaise: 10_000 }),
    makeOrder({ status: "cancelled", codAmountPaise: 99_999 }),
    makeOrder({ status: "delivered" }),
  ];

  it("keeps COD amounts separate from booked charges", () => {
    const r = computeRevenueBreakdown(orders);
    expect(r.billableOrders).toBe(4);
    expect(r.bookedChargesPaise).toBe(4 * STD_TOTAL);
    expect(r.codCollection).toEqual({
      bookedPaise: 80_000,
      collectedPaise: 50_000,
      pendingPaise: 20_000,
      notCollectedPaise: 10_000,
    });
  });

  it("splits charges into taxable value and GST", () => {
    const r = computeRevenueBreakdown(orders);
    expect(r.gstPaise).toBe(4 * STD_TAX);
    expect(r.taxableValuePaise + r.gstPaise).toBe(r.bookedChargesPaise);
  });

  it("pricing components add up to booked charges", () => {
    const r = computeRevenueBreakdown(orders);
    const sum = Object.values(r.pricingComponents).reduce((a, b) => a + b, 0);
    expect(sum).toBe(r.bookedChargesPaise);
  });

  it("counts payment modes on billable orders only", () => {
    const r = computeRevenueBreakdown(orders);
    expect(r.paymentMode.codCount).toBe(3);
    expect(r.paymentMode.prepaidCount).toBe(1);
    expect(r.paymentMode.codChargesPaise + r.paymentMode.prepaidChargesPaise).toBe(r.bookedChargesPaise);
  });
});

describe("computeGeographicBreakdown", () => {
  it("groups by city, hub and PIN code", () => {
    const g = computeGeographicBreakdown([
      makeOrder({ city: "Mumbai", pinCode: "400069", status: "delivered" }),
      makeOrder({ city: "Mumbai", pinCode: "400050", status: "failed" }),
      makeOrder({ city: "Mumbai", pinCode: "400069", status: "inTransit" }),
      makeOrder({ city: "Delhi", pinCode: "110001", status: "delivered" }),
    ]);
    expect(g.byCity[0]).toMatchObject({ city: "Mumbai", orderCount: 3, resolvedCount: 2, successRate: 50 });
    expect(g.byCity[1]).toMatchObject({ city: "Delhi", orderCount: 1, successRate: 100 });
    expect(g.byHub.find((h) => h.hubId === "HUB-MUM01")).toMatchObject({ hubName: "Andheri Hub", orderCount: 2 });
    expect(g.byHub.find((h) => h.hubId === "HUB-MUM02")).toMatchObject({ hubName: "Bandra Hub", orderCount: 1 });
    expect(g.topPincodes[0]).toMatchObject({ pinCode: "400069", orderCount: 2 });
  });

  it("keeps orders to unknown PIN codes in city totals but not in hubs", () => {
    const g = computeGeographicBreakdown([makeOrder({ city: "Mumbai", pinCode: "999999" })]);
    expect(g.byCity[0]?.orderCount).toBe(1);
    expect(g.byHub).toEqual([]);
  });
});

describe("computeTimeSeries", () => {
  it("zero-fills daily buckets and excludes cancelled orders from charges", () => {
    const ts = computeTimeSeries(
      [
        makeOrder({ createdAt: at(2026, 12, 1), status: "delivered" }),
        makeOrder({ createdAt: at(2026, 12, 3), status: "cancelled" }),
      ],
      { granularity: "day", from: new Date(2026, 11, 1), to: new Date(2026, 11, 3, 23) },
    );
    expect(ts.orderVolume.map((p) => p.value)).toEqual([1, 0, 1]);
    expect(ts.deliveries.map((p) => p.value)).toEqual([1, 0, 0]);
    expect(ts.charges.map((p) => p.value)).toEqual([STD_TOTAL, 0, 0]);
  });

  it("buckets weeks starting on Monday", () => {
    // 2 Dec 2026 is a Wednesday; its week starts Monday 30 Nov.
    const ts = computeTimeSeries([makeOrder({ createdAt: at(2026, 12, 2) })], { granularity: "week" });
    expect(ts.orderVolume).toEqual([{ timestamp: "2026-11-30", value: 1 }]);
  });

  it("returns empty series for an empty unbounded dataset", () => {
    expect(computeTimeSeries([], { granularity: "day" }).orderVolume).toEqual([]);
  });
});

describe("computeRiderMetrics", () => {
  const riders = [
    makeRider("RDR-1", { status: "busy" }),
    makeRider("RDR-2", { status: "offline" }),
    makeRider("RDR-OTHER", { status: "available" }),
  ];

  it("includes only riders who handled the given orders", () => {
    const m = computeRiderMetrics(
      [
        makeOrder({ riderId: "RDR-1", status: "delivered", durationMin: 20 }),
        makeOrder({ riderId: "RDR-1", status: "delivered", durationMin: 40 }),
        makeOrder({ riderId: "RDR-2", status: "failed" }),
        makeOrder({ status: "created" }),
      ],
      riders,
    );
    expect(m.totalAssignedRiders).toBe(2);
    expect(m.byRider.map((r) => r.riderId)).toEqual(["RDR-1", "RDR-2"]);
    expect(m.topPerformer?.riderId).toBe("RDR-1");
    expect(m.avgDeliveryMinutes).toBe(30);
    expect(m.avgDeliveriesPerRider).toBe(1);
    expect(m.utilization).toEqual({ available: 0, busy: 1, offline: 1 });
  });

  it("never exposes rider contact details", () => {
    const m = computeRiderMetrics([makeOrder({ riderId: "RDR-1" })], riders);
    expect(JSON.stringify(m)).not.toContain("+91");
  });

  it("has no top performer when nothing was delivered", () => {
    const m = computeRiderMetrics([makeOrder({ riderId: "RDR-1", status: "assigned" })], riders);
    expect(m.topPerformer).toBeNull();
  });
});

describe("metrics on deterministic seed data", () => {
  const seed = generateSeedData();

  it("per-merchant totals add up to the full dataset", () => {
    const perMerchant = seed.merchants.map(
      (m) => computeKPIs(seed.orders.filter((o) => o.merchantId === m.id)).totalOrders,
    );
    expect(perMerchant.reduce((a, b) => a + b, 0)).toBe(seed.orders.length);
  });

  it("is reproducible across runs", () => {
    expect(computeKPIs(generateSeedData().orders)).toEqual(computeKPIs(seed.orders));
  });
});
