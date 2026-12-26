import { type AnalyticsFilters, type OrderStatus, type ServiceType } from "@/lib/types";
import { toLocalDateKey } from "@/lib/format";

interface DrilldownExtra {
  status?: OrderStatus;
  serviceType?: ServiceType;
  city?: string;
}

/** Link to the orders list filtered to the same slice the analytics view is showing. */
export function ordersHref(filters: AnalyticsFilters, extra: DrilldownExtra = {}): string {
  const p = new URLSearchParams();
  if (filters.dateFrom) p.set("dateFrom", toLocalDateKey(filters.dateFrom));
  if (filters.dateTo) p.set("dateTo", toLocalDateKey(filters.dateTo));
  const city = extra.city ?? filters.city;
  if (city) p.set("city", city);
  const serviceType = extra.serviceType ?? filters.serviceType;
  if (serviceType) p.set("serviceType", serviceType);
  if (extra.status) p.set("status", extra.status);
  const qs = p.toString();
  return qs ? `/merchant/orders?${qs}` : "/merchant/orders";
}
