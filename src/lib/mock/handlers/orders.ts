import { http, HttpResponse, delay } from "msw";
import { getAll, getById, runTransaction } from "@/lib/mock/db";
import { type Order, type PaginatedResponse } from "@/lib/types";
import { createOrderSchema } from "@/lib/validations/order";
import { orderActionSchema } from "@/lib/validations/order-action";
import { calculatePrice } from "@/features/orders/pricing";
import { checkServiceability, calculateDistance } from "@/features/orders/serviceability";
import { getHubForPincode } from "@/lib/mock/seed/geography";
import { applyOrderAction, OrderActionError, type ActionCaller } from "@/features/orders/actions";
import { promisedByFor } from "@/features/orders/order-defaults";
import { maskPhone, toMerchantOrderView } from "@/features/orders/visibility";
import { buildTimeline } from "@/features/tracking/timeline";
import { staffEtaAndSla } from "@/features/tracking/staff-insights";
import { isOfferLive } from "@/features/riders/dispatch";
import { type OrderInsights, ACTIVE_RIDER_STATUSES, FAILURE_REASON_LABELS, MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { newAwb, newId, newOtp, newTrackingToken } from "@/lib/mock/id";
import { broadcastChange } from "@/lib/mock/sync";
import { err, issueDetails, ok, readJson, requireCaller } from "./auth-guard";

/** yyyy-mm-dd is a calendar day in the user's local time; `new Date("yyyy-mm-dd")` would read it as UTC. */
function localDayStart(value: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return new Date(value).getTime();
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
}

/** Merchants see only their own orders; admins see every order. Riders use /api/rider/tasks. */
function canRead(caller: ActionCaller, order: Order): boolean {
  if (caller.role === "admin") return true;
  return caller.role === "merchant" && !!caller.merchantId && caller.merchantId === order.merchantId;
}

function viewFor(caller: ActionCaller, order: Order): Order {
  return toMerchantOrderView(order, caller.role === "admin" ? "admin" : "merchant");
}

async function findReadable(caller: ActionCaller, idOrAwb: string): Promise<Order | undefined> {
  let order = await getById("orders", idOrAwb);
  if (!order) order = (await getAll("orders")).find((o) => o.awb === idOrAwb);
  // Someone else's order answers exactly like a missing one.
  return order && canRead(caller, order) ? order : undefined;
}

export const orderHandlers = [
  http.get("/api/orders", async ({ request }) => {
    await delay(80);
    const caller = await requireCaller(request, "orders:read");
    if (caller instanceof Response) return caller;

    const url = new URL(request.url);
    const requested = url.searchParams.get("merchantId");
    let merchantId: string | null = requested;
    if (caller.role !== "admin") {
      if (!caller.merchantId) return err("FORBIDDEN", "Your account is not linked to a business", 403);
      if (requested && requested !== caller.merchantId) {
        return err("FORBIDDEN", "You can only list your own orders", 403);
      }
      merchantId = caller.merchantId;
    }

    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const perPage = Math.min(200, Math.max(1, Number(url.searchParams.get("perPage") ?? "20") || 20));
    const status = url.searchParams.get("status");
    const serviceType = url.searchParams.get("serviceType");
    const search = url.searchParams.get("search");
    const dateFrom = url.searchParams.get("dateFrom");
    const dateTo = url.searchParams.get("dateTo");
    const city = url.searchParams.get("city");
    const sortBy = url.searchParams.get("sortBy") ?? "createdAt";
    const sortOrder = url.searchParams.get("sortOrder") ?? "desc";

    let filtered = await getAll("orders");
    if (merchantId) filtered = filtered.filter((o) => o.merchantId === merchantId);
    if (status) filtered = filtered.filter((o) => o.status === status);
    if (serviceType) filtered = filtered.filter((o) => o.serviceType === serviceType);
    if (search) {
      const q = search.toLowerCase();
      filtered = filtered.filter(
        (o) =>
          o.id.toLowerCase().includes(q) ||
          o.awb.toLowerCase().includes(q) ||
          o.deliveryAddress.city.toLowerCase().includes(q) ||
          (o.customer?.name.toLowerCase().includes(q) ?? false),
      );
    }
    if (city) {
      const c = city.toLowerCase();
      filtered = filtered.filter((o) => o.deliveryAddress.city.toLowerCase() === c);
    }
    if (dateFrom) {
      const from = localDayStart(dateFrom);
      filtered = filtered.filter((o) => new Date(o.createdAt).getTime() >= from);
    }
    if (dateTo) {
      const to = localDayStart(dateTo) + 86_400_000;
      filtered = filtered.filter((o) => new Date(o.createdAt).getTime() < to);
    }

    filtered.sort((a, b) => {
      let aVal: string | number;
      let bVal: string | number;
      switch (sortBy) {
        case "amount":
          aVal = a.pricing.totalPaise;
          bVal = b.pricing.totalPaise;
          break;
        case "id":
          aVal = a.id;
          bVal = b.id;
          break;
        default:
          aVal = new Date(a.createdAt).getTime();
          bVal = new Date(b.createdAt).getTime();
      }
      if (aVal < bVal) return sortOrder === "asc" ? -1 : 1;
      if (aVal > bVal) return sortOrder === "asc" ? 1 : -1;
      return 0;
    });

    const total = filtered.length;
    const start = (page - 1) * perPage;
    const result: PaginatedResponse<Order> = {
      items: filtered.slice(start, start + perPage).map((o) => viewFor(caller, o)),
      total,
      page,
      perPage,
      totalPages: Math.ceil(total / perPage),
    };
    return HttpResponse.json(ok(result));
  }),

  http.get("/api/orders/:id", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request, "orders:read");
    if (caller instanceof Response) return caller;

    const order = await findReadable(caller, params["id"] as string);
    if (!order) return err("NOT_FOUND", "Order not found", 404);
    return HttpResponse.json(ok(viewFor(caller, order)));
  }),

  http.post("/api/orders", async ({ request }) => {
    await delay(100);
    const caller = await requireCaller(request, "orders:write");
    if (caller instanceof Response) return caller;

    const parsed = createOrderSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return err("VALIDATION_ERROR", "Invalid order data", 400, issueDetails(parsed.error.issues));
    }
    const input = parsed.data;
    if (caller.role !== "admin" && input.merchantId !== caller.merchantId) {
      return err("FORBIDDEN", "You can only create orders for your own business", 403);
    }
    if (!(await getById("merchants", input.merchantId))) {
      return err("MERCHANT_NOT_FOUND", "Merchant not found", 404);
    }

    const svcCheck = checkServiceability(input.pickupAddress.pinCode, input.deliveryAddress.pinCode, input.serviceType);
    if (!svcCheck.serviceable) {
      return err("NOT_SERVICEABLE", svcCheck.reason ?? "Route not serviceable", 422);
    }

    const pickupHub = getHubForPincode(input.pickupAddress.pinCode);
    const deliveryHub = getHubForPincode(input.deliveryAddress.pinCode);
    const distance =
      pickupHub && deliveryHub ? calculateDistance(pickupHub.lat, pickupHub.lng, deliveryHub.lat, deliveryHub.lng) : 5;
    const pricing = calculatePrice({
      serviceType: input.serviceType,
      distanceKm: distance,
      weightGrams: input.weightGrams,
      codAmountPaise: input.codAmountPaise,
    });

    const now = new Date().toISOString();
    const draft: Order = {
      id: newId("ORD"),
      awb: "",
      merchantId: input.merchantId,
      serviceType: input.serviceType,
      status: "created",
      customer: { name: input.customer.name, phone: input.customer.phone, email: input.customer.email },
      pickupAddress: input.pickupAddress,
      deliveryAddress: input.deliveryAddress,
      items: input.items,
      weightGrams: input.weightGrams,
      dimensions: input.dimensions,
      codAmountPaise: input.codAmountPaise,
      pricing,
      timeline: [],
      createdAt: now,
      updatedAt: now,
      deliveryAttempts: [],
      trackingToken: newTrackingToken(),
      pickupOtp: newOtp(),
      deliveryOtp: newOtp(),
      version: 1,
    };
    draft.promisedBy = promisedByFor(draft);

    // Check-and-insert in one transaction so two tabs can't take the same ID or AWB.
    const order = await runTransaction(["orders"], async (tx) => {
      const existing = await tx.getAll("orders");
      const ids = new Set(existing.map((o) => o.id));
      const awbs = new Set(existing.map((o) => o.awb));
      let id = draft.id;
      while (ids.has(id)) id = newId("ORD");
      let awb = newAwb();
      while (awbs.has(awb)) awb = newAwb();
      const created = { ...draft, id, awb };
      tx.put("orders", created);
      return created;
    });

    broadcastChange("order-updated", order);
    return HttpResponse.json(ok(viewFor(caller, order)), { status: 201 });
  }),

  /**
   * Every lifecycle change goes through here. The order, riders and all writes
   * happen in one IndexedDB transaction: the version check and the state check
   * see the latest stored order, and a concurrent action from another tab either
   * runs entirely before or entirely after this one.
   */
  http.post("/api/orders/:id/actions", async ({ params, request }) => {
    await delay(60);
    const caller = await requireCaller(request);
    if (caller instanceof Response) return caller;

    const parsed = orderActionSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return err("VALIDATION_ERROR", "Invalid action", 400, issueDetails(parsed.error.issues));
    }
    const action = parsed.data;
    const orderId = params["id"] as string;

    try {
      const result = await runTransaction(
        ["orders", "riders", "tracking_events", "notifications", "audit_log"],
        async (tx) => {
          const order = await tx.get("orders", orderId);
          if (!order) throw new OrderActionError("NOT_FOUND", "Order not found", 404);
          const [riders, orders] = await Promise.all([tx.getAll("riders"), tx.getAll("orders")]);
          const applied = applyOrderAction({ order, caller, riders, orders, now: new Date() }, action);
          tx.put("orders", applied.order);
          for (const r of applied.riders) tx.put("riders", r);
          for (const e of applied.events) tx.put("tracking_events", e);
          for (const n of applied.notifications) tx.put("notifications", n);
          for (const a of applied.audit) tx.put("audit_log", a);
          return applied;
        },
      );

      // Only after the commit: other tabs refetch what is actually stored.
      broadcastChange("order-updated", result.order);
      for (const r of result.riders) broadcastChange("rider-updated", r);
      for (const n of result.notifications) broadcastChange("notification-created", n);
      for (const a of result.audit) broadcastChange("audit-created", a);

      const body = caller.role === "rider" ? { id: result.order.id, status: result.order.status, version: result.order.version } : viewFor(caller, result.order);
      return HttpResponse.json(ok(body));
    } catch (e) {
      if (e instanceof OrderActionError) return err(e.code, e.message, e.status);
      throw e;
    }
  }),

  /**
   * Everything the merchant and admin order pages show beyond the order
   * itself: the staff timeline, ETA and SLA (same functions as the exception
   * queue), delivery attempts, the assigned rider and the offer state.
   * The rider's position is included only while the order is with them.
   */
  http.get("/api/orders/:id/insights", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request, "orders:read");
    if (caller instanceof Response) return caller;

    const order = await findReadable(caller, params["id"] as string);
    if (!order) return err("NOT_FOUND", "Order not found", 404);

    const now = new Date();
    const [events, riders] = await Promise.all([getAll("tracking_events"), getAll("riders")]);
    const rider = order.riderId ? riders.find((r) => r.id === order.riderId) : undefined;
    const { eta, sla } = staffEtaAndSla(order, rider, now);
    const isAdmin = caller.role === "admin";
    const withRider = ACTIVE_RIDER_STATUSES.includes(order.status);

    let offer: OrderInsights["offer"];
    if (order.status === "confirmed" && order.offer) {
      const live = isOfferLive(order.offer, now.getTime());
      const handled = order.offer.passedBy.includes(order.offer.riderId);
      const holder = riders.find((r) => r.id === order.offer!.riderId);
      offer = {
        state: live ? "pending" : handled || !order.offer.riderId ? "closed" : "expired",
        expiresAt: order.offer.expiresAt,
        passedCount: order.offer.passedBy.length,
        ...(isAdmin && live && holder ? { riderId: holder.id, riderName: holder.name } : {}),
      };
    }

    const insights: OrderInsights = {
      orderId: order.id,
      version: order.version ?? 1,
      timeline: buildTimeline(
        order,
        events.filter((e) => e.orderId === order.id),
        { audience: isAdmin ? "admin" : "merchant" },
      ),
      eta,
      sla,
      attempts: (order.deliveryAttempts ?? []).map((a) => ({
        attempt: a.attempt,
        at: a.at,
        reason: FAILURE_REASON_LABELS[a.reason],
        ...(a.note ? { note: a.note } : {}),
      })),
      maxAttempts: MAX_DELIVERY_ATTEMPTS,
      rider: rider
        ? {
            id: rider.id,
            name: rider.name,
            vehicleType: rider.vehicleType,
            rating: rider.rating,
            phone: maskPhone(rider.phone),
            status: rider.status,
            ...(withRider && rider.locationUpdatedAt
              ? { location: rider.currentLocation, locationUpdatedAt: rider.locationUpdatedAt }
              : {}),
          }
        : undefined,
      offer,
      trackingPath: order.trackingToken ? `/track/${order.trackingToken}` : undefined,
      ops: order.ops
        ? { acknowledgedAt: order.ops.acknowledgedAt, escalatedAt: order.ops.escalatedAt, escalationNote: order.ops.escalationNote }
        : undefined,
    };
    return HttpResponse.json(ok(insights));
  }),

  http.get("/api/orders/:id/tracking", async ({ params, request }) => {
    await delay(50);
    const caller = await requireCaller(request, "orders:read");
    if (caller instanceof Response) return caller;

    const order = await findReadable(caller, params["id"] as string);
    if (!order) return err("NOT_FOUND", "Order not found", 404);

    const events = (await getAll("tracking_events"))
      .filter((e) => e.orderId === order.id)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    return HttpResponse.json(ok(events));
  }),
];
