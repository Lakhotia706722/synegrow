import {
  type Order,
  type OrderStatus,
  type Rider,
  type ServiceType,
  type MerchantKPIs,
  type ComparisonDelta,
  type DeliveryPerformance,
  type ServicePerformance,
  type StatusTrendPoint,
  type RevenueBreakdown,
  type GeographicBreakdown,
  type CityMetrics,
  type HubMetrics,
  type PincodeMetrics,
  type TimeSeriesData,
  type RiderMetrics,
  type RiderPerformance,
  ORDER_STATUSES,
} from "@/lib/types";
import { deliveryDurationMinutes, wasDeliveredOnTime } from "@/features/tracking/sla";
import { HUBS, PINCODE_MAP } from "@/lib/mock/seed/geography";
import { isAnalyzableOrder, bucketKey, bucketKeysInRange } from "./filters";

export const SERVICE_TYPES: ServiceType[] = ["instant", "sameDay", "nextDay", "onDemand"];

const PENDING_STATUSES: ReadonlySet<OrderStatus> = new Set<OrderStatus>([
  "created",
  "confirmed",
  "assigned",
  "pickedUp",
  "inTransit",
  "outForDelivery",
]);

function safeDiv(numerator: number, denominator: number): number {
  return denominator === 0 ? 0 : numerator / denominator;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pct(numerator: number, denominator: number): number {
  return round2(safeDiv(numerator, denominator) * 100);
}

function sum<T>(items: T[], pick: (item: T) => number): number {
  let total = 0;
  for (const item of items) total += pick(item);
  return total;
}

function mean(values: number[]): number {
  return Math.round(safeDiv(sum(values, (v) => v), values.length));
}

/**
 * Minutes from booking to delivery (`deliveredAt`). Undefined when the order is
 * not delivered or the delivery time was never recorded. Defined by the SLA
 * engine so analytics, merchant and admin views agree.
 */
export function deliveryMinutes(order: Order): number | undefined {
  return deliveryDurationMinutes(order);
}

/** True only for a delivered order known to have met its deadline. */
export function isOnTime(order: Order): boolean {
  return wasDeliveredOnTime(order) === true;
}

/** Average delivery time over the orders whose delivery time is recorded. */
function avgDeliveryMinutesOf(orders: Order[]): number {
  return mean(orders.flatMap((o) => {
    const m = deliveryDurationMinutes(o);
    return m === undefined ? [] : [m];
  }));
}

/** On-time and judged counts; orders whose outcome can't be known are left out of both. */
function onTimeCounts(orders: Order[]): { onTime: number; judged: number } {
  let onTime = 0;
  let judged = 0;
  for (const o of orders) {
    const result = wasDeliveredOnTime(o);
    if (result === undefined) continue;
    judged += 1;
    if (result) onTime += 1;
  }
  return { onTime, judged };
}

function onTimePct(orders: Order[]): number {
  const { onTime, judged } = onTimeCounts(orders);
  return pct(onTime, judged);
}

function isResolved(o: Order): boolean {
  return o.status === "delivered" || o.status === "failed" || o.status === "rto";
}

function isBillable(o: Order): boolean {
  return o.status !== "cancelled";
}

function isCod(o: Order): boolean {
  return o.codAmountPaise !== undefined && o.codAmountPaise > 0;
}

export function comparisonDelta(current: number, previous: number): ComparisonDelta {
  return {
    current,
    previous,
    changePercent: previous === 0 ? null : round2(((current - previous) / Math.abs(previous)) * 100),
  };
}

export function computeKPIs(input: Order[], previousInput?: Order[]): MerchantKPIs {
  const orders = input.filter(isAnalyzableOrder);
  const count = (status: OrderStatus) => orders.filter((o) => o.status === status).length;

  const delivered = orders.filter((o) => o.status === "delivered");
  const billable = orders.filter(isBillable);
  const resolvedDeliveries = orders.filter(isResolved).length;
  const cancelledOrders = count("cancelled");
  const rtoOrders = count("rto");
  const bookedChargesPaise = sum(billable, (o) => o.pricing.totalPaise);

  const kpis: MerchantKPIs = {
    totalOrders: orders.length,
    resolvedDeliveries,
    deliveredOrders: delivered.length,
    pendingOrders: orders.filter((o) => PENDING_STATUSES.has(o.status)).length,
    failedOrders: count("failed"),
    cancelledOrders,
    rtoOrders,
    deliverySuccessRate: pct(delivered.length, resolvedDeliveries),
    avgDeliveryMinutes: avgDeliveryMinutesOf(delivered),
    onTimeRate: onTimePct(delivered),
    bookedChargesPaise,
    avgChargePaise: Math.round(safeDiv(bookedChargesPaise, billable.length)),
    cancellationRate: pct(cancelledOrders, orders.length),
    rtoRate: pct(rtoOrders, resolvedDeliveries),
    statusBreakdown: ORDER_STATUSES.map((status) => ({ status, count: count(status) })).filter(
      (s) => s.count > 0,
    ),
  };

  if (previousInput) {
    const prev = computeKPIs(previousInput);
    kpis.comparisons = {
      totalOrders: comparisonDelta(kpis.totalOrders, prev.totalOrders),
      deliveredOrders: comparisonDelta(kpis.deliveredOrders, prev.deliveredOrders),
      deliverySuccessRate: comparisonDelta(kpis.deliverySuccessRate, prev.deliverySuccessRate),
      avgDeliveryMinutes: comparisonDelta(kpis.avgDeliveryMinutes, prev.avgDeliveryMinutes),
      onTimeRate: comparisonDelta(kpis.onTimeRate, prev.onTimeRate),
      bookedChargesPaise: comparisonDelta(kpis.bookedChargesPaise, prev.bookedChargesPaise),
      avgChargePaise: comparisonDelta(kpis.avgChargePaise, prev.avgChargePaise),
    };
  }

  return kpis;
}

interface RangeOptions {
  granularity: "day" | "week";
  from?: Date;
  to?: Date;
}

function resolveBuckets(orders: Order[], { granularity, from, to }: RangeOptions): string[] {
  if (orders.length === 0 && (!from || !to)) return [];
  const times = orders.map((o) => new Date(o.createdAt).getTime());
  const start = from ?? new Date(Math.min(...times));
  const end = to ?? new Date(Math.max(...times));
  return bucketKeysInRange(start, end, granularity);
}

export function computeDeliveryPerformance(input: Order[], range?: RangeOptions): DeliveryPerformance {
  const orders = input.filter(isAnalyzableOrder);
  const delivered = orders.filter((o) => o.status === "delivered");
  const resolved = orders.filter(isResolved).length;
  const { onTime: onTimeCount, judged: judgedCount } = onTimeCounts(delivered);
  const count = (status: OrderStatus) => orders.filter((o) => o.status === status).length;

  const byServiceType: ServicePerformance[] = SERVICE_TYPES.map((serviceType) => {
    const st = orders.filter((o) => o.serviceType === serviceType);
    const stDelivered = st.filter((o) => o.status === "delivered");
    const resolvedCount = st.filter(isResolved).length;
    return {
      serviceType,
      count: st.length,
      resolvedCount,
      deliveredCount: stDelivered.length,
      avgMinutes: avgDeliveryMinutesOf(stDelivered),
      successRate: pct(stDelivered.length, resolvedCount),
      onTimeRate: onTimePct(stDelivered),
    };
  });

  const granularity = range?.granularity ?? "week";
  const trendMap = new Map<string, StatusTrendPoint>();
  for (const key of resolveBuckets(orders, { granularity, from: range?.from, to: range?.to })) {
    trendMap.set(key, { timestamp: key, delivered: 0, failed: 0, cancelled: 0, rto: 0 });
  }
  for (const o of orders) {
    const point = trendMap.get(bucketKey(new Date(o.createdAt), granularity));
    if (!point) continue;
    if (o.status === "delivered") point.delivered += 1;
    else if (o.status === "failed") point.failed += 1;
    else if (o.status === "cancelled") point.cancelled += 1;
    else if (o.status === "rto") point.rto += 1;
  }

  return {
    deliveredCount: delivered.length,
    onTimeCount,
    delayedCount: judgedCount - onTimeCount,
    successRate: pct(delivered.length, resolved),
    failureRate: pct(count("failed"), resolved),
    cancellationRate: pct(count("cancelled"), orders.length),
    rtoRate: pct(count("rto"), resolved),
    avgDeliveryMinutes: avgDeliveryMinutesOf(delivered),
    byServiceType,
    statusTrend: [...trendMap.values()],
  };
}

export function computeRevenueBreakdown(input: Order[]): RevenueBreakdown {
  const orders = input.filter(isAnalyzableOrder);
  const billable = orders.filter(isBillable);
  const bookedChargesPaise = sum(billable, (o) => o.pricing.totalPaise);
  const gstPaise = sum(billable, (o) => o.pricing.taxPaise);

  const componentsOf = (list: Order[]) => ({
    basePaise: sum(list, (o) => o.pricing.basePaise),
    distancePaise: sum(list, (o) => o.pricing.distancePaise),
    weightSurchargePaise: sum(list, (o) => o.pricing.weightSurchargePaise),
    codFeePaise: sum(list, (o) => o.pricing.codFeePaise),
    surgePaise: sum(list, (o) => o.pricing.surgePaise),
    taxPaise: sum(list, (o) => o.pricing.taxPaise),
  });

  const codBillable = billable.filter(isCod);
  const prepaidBillable = billable.filter((o) => !isCod(o));
  const codAmount = (list: Order[]) => sum(list, (o) => o.codAmountPaise ?? 0);

  return {
    billableOrders: billable.length,
    bookedChargesPaise,
    taxableValuePaise: bookedChargesPaise - gstPaise,
    gstPaise,
    avgChargePaise: Math.round(safeDiv(bookedChargesPaise, billable.length)),
    byServiceType: SERVICE_TYPES.map((serviceType) => {
      const st = billable.filter((o) => o.serviceType === serviceType);
      const chargesPaise = sum(st, (o) => o.pricing.totalPaise);
      return {
        serviceType,
        count: st.length,
        chargesPaise,
        avgChargePaise: Math.round(safeDiv(chargesPaise, st.length)),
      };
    }),
    paymentMode: {
      codCount: codBillable.length,
      prepaidCount: prepaidBillable.length,
      codChargesPaise: sum(codBillable, (o) => o.pricing.totalPaise),
      prepaidChargesPaise: sum(prepaidBillable, (o) => o.pricing.totalPaise),
    },
    codCollection: {
      bookedPaise: codAmount(codBillable),
      collectedPaise: codAmount(codBillable.filter((o) => o.status === "delivered")),
      pendingPaise: codAmount(codBillable.filter((o) => PENDING_STATUSES.has(o.status))),
      notCollectedPaise: codAmount(codBillable.filter((o) => o.status === "failed" || o.status === "rto")),
    },
    pricingComponents: componentsOf(billable),
    pricingByService: SERVICE_TYPES.map((serviceType) => ({
      serviceType,
      ...componentsOf(billable.filter((o) => o.serviceType === serviceType)),
    })),
  };
}

export function computeGeographicBreakdown(input: Order[]): GeographicBreakdown {
  const orders = input.filter(isAnalyzableOrder);

  const group = (keyOf: (o: Order) => string | undefined) => {
    const map = new Map<string, Order[]>();
    for (const o of orders) {
      const key = keyOf(o);
      if (!key) continue;
      const list = map.get(key);
      if (list) list.push(o);
      else map.set(key, [o]);
    }
    return map;
  };

  const stats = (list: Order[]) => {
    const delivered = list.filter((o) => o.status === "delivered");
    const resolvedCount = list.filter(isResolved).length;
    return {
      orderCount: list.length,
      resolvedCount,
      deliveredCount: delivered.length,
      avgMinutes: avgDeliveryMinutesOf(delivered),
      successRate: pct(delivered.length, resolvedCount),
    };
  };

  const byCity: CityMetrics[] = [...group((o) => o.deliveryAddress.city)]
    .map(([city, list]) => ({
      city,
      ...stats(list),
      chargesPaise: sum(list.filter(isBillable), (o) => o.pricing.totalPaise),
    }))
    .sort((a, b) => b.orderCount - a.orderCount || a.city.localeCompare(b.city));

  const hubById = new Map(HUBS.map((h) => [h.id, h]));
  const byHub: HubMetrics[] = [...group((o) => PINCODE_MAP.get(o.deliveryAddress.pinCode)?.hubId)]
    .flatMap(([hubId, list]) => {
      const hub = hubById.get(hubId);
      return hub ? [{ hubId, hubName: hub.name, city: hub.city, ...stats(list) }] : [];
    })
    .sort((a, b) => b.orderCount - a.orderCount || a.hubName.localeCompare(b.hubName));

  const topPincodes: PincodeMetrics[] = [...group((o) => o.deliveryAddress.pinCode)]
    .map(([pinCode, list]) => ({
      pinCode,
      city: list[0]?.deliveryAddress.city ?? "",
      orderCount: list.length,
      deliveredCount: list.filter((o) => o.status === "delivered").length,
    }))
    .sort((a, b) => b.orderCount - a.orderCount || a.pinCode.localeCompare(b.pinCode))
    .slice(0, 10);

  return { byCity, byHub, topPincodes };
}

export function computeTimeSeries(input: Order[], range: RangeOptions): TimeSeriesData {
  const orders = input.filter(isAnalyzableOrder);
  const buckets = new Map<string, { orders: number; delivered: number; charges: number }>();
  for (const key of resolveBuckets(orders, range)) {
    buckets.set(key, { orders: 0, delivered: 0, charges: 0 });
  }

  for (const o of orders) {
    const bucket = buckets.get(bucketKey(new Date(o.createdAt), range.granularity));
    if (!bucket) continue;
    bucket.orders += 1;
    if (o.status === "delivered") bucket.delivered += 1;
    if (isBillable(o)) bucket.charges += o.pricing.totalPaise;
  }

  const entries = [...buckets.entries()];
  return {
    granularity: range.granularity,
    orderVolume: entries.map(([timestamp, b]) => ({ timestamp, value: b.orders })),
    charges: entries.map(([timestamp, b]) => ({ timestamp, value: b.charges })),
    deliveries: entries.map(([timestamp, b]) => ({ timestamp, value: b.delivered })),
  };
}

/**
 * Only riders who handled the given (already merchant-scoped) orders are included,
 * and only non-sensitive fields are exposed.
 */
export function computeRiderMetrics(input: Order[], riders: Rider[]): RiderMetrics {
  const assigned = input.filter((o) => isAnalyzableOrder(o) && o.riderId);
  const byRiderId = new Map<string, Order[]>();
  for (const o of assigned) {
    const id = o.riderId!;
    const list = byRiderId.get(id);
    if (list) list.push(o);
    else byRiderId.set(id, [o]);
  }

  const riderById = new Map(riders.map((r) => [r.id, r]));
  const byRider: RiderPerformance[] = [...byRiderId]
    .map(([riderId, list]) => {
      const rider = riderById.get(riderId);
      const delivered = list.filter((o) => o.status === "delivered");
      const failed = list.filter((o) => o.status === "failed" || o.status === "rto");
      return {
        riderId,
        name: rider?.name ?? "Unknown rider",
        vehicleType: rider?.vehicleType ?? "unknown",
        assignedCount: list.length,
        deliveredCount: delivered.length,
        avgMinutes: avgDeliveryMinutesOf(delivered),
        failedCount: failed.length,
        successRate: pct(delivered.length, delivered.length + failed.length),
      };
    })
    .sort((a, b) => b.deliveredCount - a.deliveredCount || a.name.localeCompare(b.name));

  const allDelivered = assigned.filter((o) => o.status === "delivered");
  const involved = [...byRiderId.keys()].flatMap((id) => {
    const r = riderById.get(id);
    return r ? [r] : [];
  });

  return {
    totalAssignedRiders: byRider.length,
    avgDeliveriesPerRider: round2(safeDiv(allDelivered.length, byRider.length)),
    avgDeliveryMinutes: avgDeliveryMinutesOf(allDelivered),
    topPerformer: byRider[0] && byRider[0].deliveredCount > 0 ? byRider[0] : null,
    byRider,
    utilization: {
      available: involved.filter((r) => r.status === "available").length,
      busy: involved.filter((r) => r.status === "busy").length,
      offline: involved.filter((r) => r.status === "offline").length,
    },
  };
}
