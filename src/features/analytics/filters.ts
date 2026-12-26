import { type Order, type ServiceType } from "@/lib/types";

export type FixedPreset = "today" | "7d" | "30d" | "90d" | "12m";

export interface OrderFilterInput {
  dateFrom?: string;
  dateTo?: string;
  city?: string;
  serviceType?: ServiceType;
}

function timeOf(iso: string): number {
  return new Date(iso).getTime();
}

/** Drops records analytics cannot reason about: unparseable dates or missing pricing. */
export function isAnalyzableOrder(order: Order): boolean {
  return (
    Number.isFinite(timeOf(order.createdAt)) &&
    Number.isFinite(timeOf(order.updatedAt)) &&
    order.pricing !== undefined &&
    Number.isFinite(order.pricing.totalPaise)
  );
}

export function filterByDateRange(orders: Order[], from?: Date, to?: Date): Order[] {
  const fromTime = from ? from.getTime() : Number.NEGATIVE_INFINITY;
  const toTime = to ? to.getTime() : Number.POSITIVE_INFINITY;
  return orders.filter((o) => {
    const t = timeOf(o.createdAt);
    return t >= fromTime && t <= toTime;
  });
}

export function filterByCity(orders: Order[], city: string): Order[] {
  const lower = city.toLowerCase();
  return orders.filter((o) => o.deliveryAddress.city.toLowerCase() === lower);
}

export function filterByServiceType(orders: Order[], serviceType: ServiceType): Order[] {
  return orders.filter((o) => o.serviceType === serviceType);
}

/** The equal-length window immediately before [from, to]. */
export function getComparisonPeriod(from: Date, to: Date): { from: Date; to: Date } {
  const durationMs = to.getTime() - from.getTime();
  const compTo = new Date(from.getTime() - 1);
  const compFrom = new Date(compTo.getTime() - durationMs);
  return { from: compFrom, to: compTo };
}

const PRESET_DAYS: Record<FixedPreset, number> = {
  today: 1,
  "7d": 7,
  "30d": 30,
  "90d": 90,
  "12m": 365,
};

/** Preset ranges in browser-local time, ending at the end of the current day. */
export function getPresetRange(preset: FixedPreset, now: Date = new Date()): { from: Date; to: Date } {
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (PRESET_DAYS[preset] - 1));
  return { from, to };
}

export function applyFilters(orders: Order[], filters: OrderFilterInput): Order[] {
  let result = orders.filter(isAnalyzableOrder);

  if (filters.dateFrom || filters.dateTo) {
    result = filterByDateRange(
      result,
      filters.dateFrom ? new Date(filters.dateFrom) : undefined,
      filters.dateTo ? new Date(filters.dateTo) : undefined,
    );
  }
  if (filters.city) result = filterByCity(result, filters.city);
  if (filters.serviceType) result = filterByServiceType(result, filters.serviceType);

  return result;
}

/** Daily buckets for ranges up to 31 days, weekly beyond that. */
export function pickGranularity(dateFrom?: string, dateTo?: string): "day" | "week" {
  if (!dateFrom || !dateTo) return "week";
  const days = (timeOf(dateTo) - timeOf(dateFrom)) / 86_400_000;
  return days <= 31 ? "day" : "week";
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function localDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Bucket key in browser-local time. Weeks start on Monday. */
export function bucketKey(date: Date, granularity: "day" | "week"): string {
  if (granularity === "day") return localDateKey(date);
  const mondayOffset = (date.getDay() + 6) % 7;
  return localDateKey(new Date(date.getFullYear(), date.getMonth(), date.getDate() - mondayOffset));
}

/** Every bucket key between from and to, so charts show gaps as zero instead of hiding them. */
export function bucketKeysInRange(from: Date, to: Date, granularity: "day" | "week"): string[] {
  const keys: string[] = [];
  const step = granularity === "day" ? 1 : 7;
  const startKey = bucketKey(from, granularity);
  const [y, m, d] = startKey.split("-").map(Number) as [number, number, number];
  const cursor = new Date(y, m - 1, d);
  // Hard cap guards against pathological ranges.
  while (cursor.getTime() <= to.getTime() && keys.length < 1000) {
    keys.push(localDateKey(cursor));
    cursor.setDate(cursor.getDate() + step);
  }
  return keys;
}
