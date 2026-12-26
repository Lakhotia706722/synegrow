import { http, HttpResponse, delay } from "msw";
import { getAll } from "@/lib/mock/db";
import {
  type AnalyticsSummary,
  type Order,
  type ServiceType,
  SERVICE_CONFIGS,
} from "@/lib/types";
import {
  computeKPIs,
  computeDeliveryPerformance,
  computeRevenueBreakdown,
  computeGeographicBreakdown,
  computeTimeSeries,
  computeRiderMetrics,
  applyFilters,
  getComparisonPeriod,
  pickGranularity,
  type OrderFilterInput,
} from "@/features/analytics";

import { type ActionCaller } from "@/features/orders/actions";
import { err, ok, requireCaller } from "./auth-guard";

/**
 * Which merchant's data the caller may see. A merchant always gets their own
 * business (naming another one is refused); an admin names any merchant.
 */
function scopeMerchant(caller: ActionCaller, requested: string | null): string | null | Response {
  if (caller.role === "admin") return requested;
  if (!caller.merchantId) return err("FORBIDDEN", "Your account is not linked to a business", 403);
  if (requested && requested !== caller.merchantId) {
    return err("FORBIDDEN", "You can only view your own business's analytics", 403);
  }
  return caller.merchantId;
}

interface ParsedQuery {
  merchantId: string;
  filters: OrderFilterInput;
  compare: boolean;
  granularity: "day" | "week";
}

function parseDate(value: string | null): string | undefined {
  if (!value) return undefined;
  return Number.isFinite(new Date(value).getTime()) ? value : undefined;
}

async function parseQuery(request: Request): Promise<ParsedQuery | Response> {
  const caller = await requireCaller(request, "analytics:read");
  if (caller instanceof Response) return caller;
  const params = new URL(request.url).searchParams;
  const merchantId = scopeMerchant(caller, params.get("merchantId"));
  if (merchantId instanceof Response) return merchantId;
  if (!merchantId) {
    return err("MERCHANT_REQUIRED", "merchantId is required for analytics queries", 400);
  }

  const rawService = params.get("serviceType");
  if (rawService && !(rawService in SERVICE_CONFIGS)) {
    return err("INVALID_SERVICE_TYPE", `Unknown service type: ${rawService}`, 400);
  }

  const dateFrom = parseDate(params.get("dateFrom"));
  const dateTo = parseDate(params.get("dateTo"));
  const rawGranularity = params.get("granularity");

  return {
    merchantId,
    filters: {
      dateFrom,
      dateTo,
      city: params.get("city") ?? undefined,
      serviceType: (rawService as ServiceType | null) ?? undefined,
    },
    compare: params.get("compare") === "true",
    granularity:
      rawGranularity === "day" || rawGranularity === "week"
        ? rawGranularity
        : pickGranularity(dateFrom, dateTo),
  };
}

async function merchantOrders(merchantId: string): Promise<Order[]> {
  const orders = await getAll("orders");
  return orders.filter((o) => o.merchantId === merchantId);
}

function rangeOf(filters: OrderFilterInput) {
  return {
    from: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
    to: filters.dateTo ? new Date(filters.dateTo) : undefined,
  };
}

export const analyticsHandlers = [
  http.get("/api/analytics/summary", async ({ request }) => {
    await delay(100);
    const caller = await requireCaller(request, "analytics:read");
    if (caller instanceof Response) return caller;
    const merchantId = scopeMerchant(caller, new URL(request.url).searchParams.get("merchantId"));
    if (merchantId instanceof Response) return merchantId;

    let orders = await getAll("orders");
    if (merchantId) orders = orders.filter((o) => o.merchantId === merchantId);

    const riders = await getAll("riders");
    const kpis = computeKPIs(orders);

    // Same metric definitions as /kpis; onTimeRate stays a 0–1 fraction for the dashboard.
    const summary: AnalyticsSummary = {
      totalOrders: kpis.totalOrders,
      deliveredOrders: kpis.deliveredOrders,
      avgDeliveryMinutes: kpis.avgDeliveryMinutes,
      onTimeRate: kpis.onTimeRate / 100,
      revenueTodayPaise: kpis.bookedChargesPaise,
      activeRiders: riders.filter((r) => r.status === "available" || r.status === "busy").length,
      deliverySuccessRate: kpis.deliverySuccessRate,
      resolvedDeliveries: kpis.resolvedDeliveries,
    };

    return HttpResponse.json(ok(summary));
  }),

  http.get("/api/analytics/kpis", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = await merchantOrders(q.merchantId);
    const current = applyFilters(orders, q.filters);

    let previous: Order[] | undefined;
    if (q.compare && q.filters.dateFrom && q.filters.dateTo) {
      const comp = getComparisonPeriod(new Date(q.filters.dateFrom), new Date(q.filters.dateTo));
      previous = applyFilters(orders, {
        ...q.filters,
        dateFrom: comp.from.toISOString(),
        dateTo: comp.to.toISOString(),
      });
    }

    return HttpResponse.json(ok(computeKPIs(current, previous)));
  }),

  http.get("/api/analytics/delivery-performance", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = applyFilters(await merchantOrders(q.merchantId), q.filters);
    return HttpResponse.json(
      ok(computeDeliveryPerformance(orders, { granularity: q.granularity, ...rangeOf(q.filters) })),
    );
  }),

  http.get("/api/analytics/revenue", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = applyFilters(await merchantOrders(q.merchantId), q.filters);
    return HttpResponse.json(ok(computeRevenueBreakdown(orders)));
  }),

  http.get("/api/analytics/geographic", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = applyFilters(await merchantOrders(q.merchantId), q.filters);
    return HttpResponse.json(ok(computeGeographicBreakdown(orders)));
  }),

  http.get("/api/analytics/time-series", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = applyFilters(await merchantOrders(q.merchantId), q.filters);
    return HttpResponse.json(
      ok(computeTimeSeries(orders, { granularity: q.granularity, ...rangeOf(q.filters) })),
    );
  }),

  http.get("/api/analytics/riders", async ({ request }) => {
    await delay(80);
    const q = await parseQuery(request);
    if (q instanceof Response) return q;

    const orders = applyFilters(await merchantOrders(q.merchantId), q.filters);
    const riders = await getAll("riders");
    return HttpResponse.json(ok(computeRiderMetrics(orders, riders)));
  }),
];
