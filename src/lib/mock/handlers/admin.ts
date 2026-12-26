import { http, HttpResponse, delay } from "msw";
import { getAll } from "@/lib/mock/db";
import {
  type ActivityItem,
  type AdminHubRow,
  type AdminLiveSnapshot,
  type AdminMerchantRow,
  type AdminOverview,
  type AdminRiderRow,
  type AuditEntry,
  type Order,
  type ServiceType,
  ACTIVE_RIDER_STATUSES,
  SERVICE_CONFIGS,
} from "@/lib/types";
import {
  applyFilters,
  computeDeliveryPerformance,
  computeGeographicBreakdown,
  computeKPIs,
  computeRiderMetrics,
  pickGranularity,
  type OrderFilterInput,
} from "@/features/analytics";
import { buildExceptionQueue } from "@/features/admin/exceptions";
import { staffEtaAndSla } from "@/features/tracking/staff-insights";
import { needsAttention } from "@/features/tracking/sla";
import { activeJobCount, isOfferLive } from "@/features/riders/dispatch";
import { maskPhone } from "@/features/orders/visibility";
import { ok, requireCaller } from "./auth-guard";

/**
 * Platform-wide views for the admin control tower. Every figure is computed
 * from the stored orders with the same functions the merchant analytics use
 * (`computeKPIs`, `computeDeliveryPerformance`, …) and the same SLA judgement
 * as the order pages (`staffEtaAndSla`), so numbers agree across screens.
 * All routes need `admin:platform`; merchants and riders get 403.
 */

const OPEN_STATUSES = new Set(["confirmed", ...ACTIVE_RIDER_STATUSES, "failed"]);

function parseFilters(url: URL): OrderFilterInput {
  const p = url.searchParams;
  const service = p.get("serviceType");
  const valid = (v: string | null) => (v && Number.isFinite(new Date(v).getTime()) ? v : undefined);
  return {
    dateFrom: valid(p.get("dateFrom")),
    dateTo: valid(p.get("dateTo")),
    city: p.get("city") || undefined,
    serviceType: service && service in SERVICE_CONFIGS ? (service as ServiceType) : undefined,
  };
}

const AUDIT_LABELS: Record<AuditEntry["action"], string> = {
  "order.assign": "Rider assigned by admin",
  "order.cancel": "Order cancelled",
  "order.reattempt": "Reattempt dispatched",
  "order.reattempt_override": "Reattempt override",
  "order.rto": "Return to origin",
  "order.confirm": "Order confirmed",
  "order.offer": "Offer sent by admin",
  "order.reassign": "Rider reassigned",
  "order.acknowledge": "Exception acknowledged",
  "order.escalate": "Exception escalated",
  "offer.accept": "Offer accepted",
  "offer.decline": "Offer declined",
  "offer.expire": "Offer expired",
  "rider.availability": "Rider availability changed",
};

const EVENT_LABELS: Record<string, string> = {
  created: "Order created",
  confirmed: "Order confirmed",
  assigned: "Rider assigned",
  pickedUp: "Pickup confirmed",
  inTransit: "In transit",
  outForDelivery: "Out for delivery",
  delivered: "Delivery confirmed",
  failed: "Delivery attempt failed",
  cancelled: "Order cancelled",
  rto: "Return to origin",
};

export const adminHandlers = [
  http.get("/api/admin/overview", async ({ request }) => {
    await delay(80);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const filters = parseFilters(new URL(request.url));
    const now = new Date();
    const [allOrders, riders, merchants, hubs, notifications] = await Promise.all([
      getAll("orders"),
      getAll("riders"),
      getAll("merchants"),
      getAll("hubs"),
      getAll("notifications"),
    ]);
    const orders = applyFilters(allOrders, filters);
    const riderById = new Map(riders.map((r) => [r.id, r]));

    let atRisk = 0;
    let breached = 0;
    let active = 0;
    for (const o of orders) {
      if (!OPEN_STATUSES.has(o.status)) continue;
      active++;
      const { sla } = staffEtaAndSla(o, o.riderId ? riderById.get(o.riderId) : undefined, now);
      if (sla.state === "breached") breached++;
      else if (needsAttention(sla)) atRisk++;
    }
    const exceptions = buildExceptionQueue({ orders, riders, merchants, notifications, now });

    const overview: AdminOverview = {
      kpis: computeKPIs(orders),
      performance: computeDeliveryPerformance(orders, {
        granularity: pickGranularity(filters.dateFrom, filters.dateTo),
        from: filters.dateFrom ? new Date(filters.dateFrom) : undefined,
        to: filters.dateTo ? new Date(filters.dateTo) : undefined,
      }),
      geography: computeGeographicBreakdown(orders),
      activeOrders: active,
      atRiskOrders: atRisk,
      breachedOrders: breached,
      openExceptions: exceptions.filter((e) => !e.acknowledged).length,
      merchants: { total: merchants.length, active: merchants.filter((m) => m.status === "active").length },
      riders: {
        total: riders.length,
        available: riders.filter((r) => r.status === "available").length,
        busy: riders.filter((r) => r.status === "busy").length,
        offline: riders.filter((r) => r.status === "offline").length,
      },
      hubs: { total: hubs.length, cities: new Set(hubs.map((h) => h.city)).size },
      generatedAt: now.toISOString(),
    };
    return HttpResponse.json(ok(overview));
  }),

  /** Points for the live operations map: riders on shift, open pickups and drop-offs, hubs. */
  http.get("/api/admin/live", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const city = new URL(request.url).searchParams.get("city") || undefined;
    const [orders, riders, hubs] = await Promise.all([getAll("orders"), getAll("riders"), getAll("hubs")]);
    const hubById = new Map(hubs.map((h) => [h.id, h]));

    const snapshot: AdminLiveSnapshot = {
      riders: riders
        .filter((r) => r.status !== "offline")
        .map((r) => ({
          id: r.id,
          name: r.name,
          status: r.status,
          vehicleType: r.vehicleType,
          hubId: r.hubId,
          city: hubById.get(r.hubId)?.city ?? "",
          location: r.currentLocation,
          locationUpdatedAt: r.locationUpdatedAt,
          activeJobs: activeJobCount(r.id, orders),
        }))
        .filter((r) => !city || r.city === city),
      orders: orders
        .filter((o) => o.status === "confirmed" || ACTIVE_RIDER_STATUSES.includes(o.status))
        .filter((o) => !city || o.deliveryAddress.city === city)
        .map((o) => {
          const leg = o.status === "confirmed" || o.status === "assigned" ? "pickup" : "dropoff";
          const a = leg === "pickup" ? o.pickupAddress : o.deliveryAddress;
          return {
            orderId: o.id,
            awb: o.awb,
            status: o.status,
            serviceType: o.serviceType,
            city: o.deliveryAddress.city,
            leg,
            location: { lat: a.lat, lng: a.lng },
            riderId: o.riderId,
          } as const;
        }),
      hubs: hubs
        .filter((h) => !city || h.city === city)
        .map((h) => ({ id: h.id, name: h.name, city: h.city, location: { lat: h.lat, lng: h.lng } })),
      generatedAt: new Date().toISOString(),
    };
    return HttpResponse.json(ok(snapshot));
  }),

  http.get("/api/admin/exceptions", async ({ request }) => {
    await delay(70);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const [orders, riders, merchants, notifications] = await Promise.all([
      getAll("orders"),
      getAll("riders"),
      getAll("merchants"),
      getAll("notifications"),
    ]);
    const items = buildExceptionQueue({ orders, riders, merchants, notifications, now: new Date() });
    return HttpResponse.json(ok(items));
  }),

  /**
   * Platform activity: audit entries (admin actions, offer answers, expiries)
   * merged with shipment status changes. Summaries never carry OTPs, phone
   * numbers or addresses; operations notes are left out (they are in the audit trail).
   */
  http.get("/api/admin/activity", async ({ request }) => {
    await delay(70);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const url = new URL(request.url);
    const limit = Math.min(500, Math.max(1, Number(url.searchParams.get("limit") ?? "100") || 100));
    const entityId = url.searchParams.get("entityId");
    const source = url.searchParams.get("source");

    const [audit, events, orders] = await Promise.all([
      getAll("audit_log"),
      getAll("tracking_events"),
      getAll("orders"),
    ]);
    const awbById = new Map(orders.map((o) => [o.id, o.awb]));

    const fromAudit: ActivityItem[] = audit.map((a) => ({
      id: a.id,
      at: a.at,
      source: "audit",
      action: a.action,
      label: AUDIT_LABELS[a.action] ?? a.action,
      actor: a.actorRole === "rider" ? a.actorUserId : a.actorRole === "system" ? "System" : a.actorUserId,
      actorRole: a.actorRole,
      entityType: a.entityType,
      entityId: a.entityId,
      awb: a.entityType === "order" ? awbById.get(a.entityId) : undefined,
      summary: a.summary,
      reason: a.reason,
    }));
    const fromEvents: ActivityItem[] = events
      .filter((e) => e.kind !== "note")
      .map((e) => ({
        id: e.id,
        at: e.timestamp,
        source: "event",
        action: `status.${e.status}`,
        label: EVENT_LABELS[e.status] ?? e.status,
        actor: e.actor ?? "system",
        actorRole: e.actor?.startsWith("RDR") ? "rider" : (e.actor ?? "system"),
        entityType: "order",
        entityId: e.orderId,
        awb: awbById.get(e.orderId),
        // Status names only: free-text descriptions can name riders and reasons.
        summary: EVENT_LABELS[e.status] ?? e.status,
      }));

    let items = [...fromAudit, ...fromEvents];
    if (entityId) items = items.filter((i) => i.entityId === entityId || i.awb === entityId);
    if (source === "audit" || source === "event") items = items.filter((i) => i.source === source);
    items.sort((a, b) => b.at.localeCompare(a.at));
    return HttpResponse.json(ok(items.slice(0, limit)));
  }),

  http.get("/api/admin/riders", async ({ request }) => {
    await delay(70);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const now = Date.now();
    const [orders, riders, hubs] = await Promise.all([getAll("orders"), getAll("riders"), getAll("hubs")]);
    const hubById = new Map(hubs.map((h) => [h.id, h]));
    const perf = new Map(computeRiderMetrics(orders, riders).byRider.map((p) => [p.riderId, p]));

    const rows: AdminRiderRow[] = riders.map((r) => {
      const p = perf.get(r.id);
      const hub = hubById.get(r.hubId);
      return {
        id: r.id,
        name: r.name,
        phone: maskPhone(r.phone),
        vehicleType: r.vehicleType,
        hubId: r.hubId,
        hubName: hub?.name ?? r.hubId,
        city: hub?.city ?? "",
        status: r.status,
        rating: r.rating,
        activeJobs: activeJobCount(r.id, orders),
        pendingOffers: orders.filter((o) => o.status === "confirmed" && o.offer?.riderId === r.id && isOfferLive(o.offer, now)).length,
        assignedCount: p?.assignedCount ?? 0,
        deliveredCount: p?.deliveredCount ?? 0,
        failedCount: p?.failedCount ?? 0,
        successRate: p?.successRate ?? 0,
        avgMinutes: p?.avgMinutes ?? 0,
        deliveriesToday: r.deliveriesToday,
        locationUpdatedAt: r.locationUpdatedAt,
      };
    });
    rows.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    return HttpResponse.json(ok(rows));
  }),

  http.get("/api/admin/merchants", async ({ request }) => {
    await delay(70);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const now = new Date();
    const [orders, merchants, riders, notifications] = await Promise.all([
      getAll("orders"),
      getAll("merchants"),
      getAll("riders"),
      getAll("notifications"),
    ]);
    const byMerchant = new Map<string, Order[]>();
    for (const o of orders) {
      const list = byMerchant.get(o.merchantId);
      if (list) list.push(o);
      else byMerchant.set(o.merchantId, [o]);
    }
    const exceptions = buildExceptionQueue({ orders, riders, merchants, notifications, now });

    const rows: AdminMerchantRow[] = merchants.map((m) => {
      const own = byMerchant.get(m.id) ?? [];
      const k = computeKPIs(applyFilters(own, {}));
      return {
        id: m.id,
        businessName: m.businessName,
        contactName: m.name,
        category: m.category,
        city: m.address.city,
        plan: m.plan,
        status: m.status,
        createdAt: m.createdAt,
        totalOrders: k.totalOrders,
        activeOrders: own.filter((o) => OPEN_STATUSES.has(o.status)).length,
        deliveredOrders: k.deliveredOrders,
        deliverySuccessRate: k.deliverySuccessRate,
        onTimeRate: k.onTimeRate,
        bookedChargesPaise: k.bookedChargesPaise,
        openExceptions: exceptions.filter((e) => e.merchantId === m.id && !e.acknowledged).length,
      };
    });
    rows.sort((a, b) => a.businessName.localeCompare(b.businessName));
    return HttpResponse.json(ok(rows));
  }),

  http.get("/api/admin/hubs", async ({ request }) => {
    await delay(60);
    const caller = await requireCaller(request, "admin:platform");
    if (caller instanceof Response) return caller;

    const [orders, riders, hubs] = await Promise.all([getAll("orders"), getAll("riders"), getAll("hubs")]);
    const geo = new Map(computeGeographicBreakdown(orders).byHub.map((h) => [h.hubId, h]));
    const riderHub = new Map(riders.map((r) => [r.id, r.hubId]));

    const rows: AdminHubRow[] = hubs.map((h) => {
      const own = riders.filter((r) => r.hubId === h.id);
      const g = geo.get(h.id);
      return {
        id: h.id,
        name: h.name,
        city: h.city,
        address: h.address,
        capacity: h.capacity,
        riders: {
          total: own.length,
          available: own.filter((r) => r.status === "available").length,
          busy: own.filter((r) => r.status === "busy").length,
          offline: own.filter((r) => r.status === "offline").length,
        },
        activeShipments: orders.filter(
          (o) => ACTIVE_RIDER_STATUSES.includes(o.status) && o.riderId && riderHub.get(o.riderId) === h.id,
        ).length,
        totalOrders: g?.orderCount ?? 0,
        deliveredOrders: g?.deliveredCount ?? 0,
        successRate: g?.successRate ?? 0,
      };
    });
    rows.sort((a, b) => a.city.localeCompare(b.city) || a.name.localeCompare(b.name));
    return HttpResponse.json(ok(rows));
  }),
];
