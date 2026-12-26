import { describe, it, expect } from "vitest";
import {
  type Notification, type Order, type Rider, type RiderTaskView, MAX_DELIVERY_ATTEMPTS, OFFER_TTL_MS,
} from "@/lib/types";
import { applyOrderAction, OrderActionError, type ActionCaller } from "@/features/orders/actions";
import { orderActionSchema, type OrderAction } from "@/lib/validations/order-action";
import { expireOffer, hasUnhandledExpiredOffer, nextOfferExpiry } from "@/features/orders/offer-expiry";
import { buildExceptionQueue } from "@/features/admin/exceptions";
import { buildTimeline } from "@/features/tracking/timeline";
import { staffEtaAndSla } from "@/features/tracking/staff-insights";
import { onOrderStatusChange } from "@/features/notifications/service";
import { filterRiderTasks, riderDaySummary, sortRiderTasks } from "@/features/riders/day-summary";
import { makeOrder, makeRider } from "../fixtures/analytics-orders";

const NOW = new Date(2026, 11, 25, 12, 0);
const MERCHANT: ActionCaller = { userId: "USR-M", role: "merchant", merchantId: "MER-A" };
const ADMIN: ActionCaller = { userId: "USR-ADMIN", role: "admin" };
const rider = (riderId: string): ActionCaller => ({ userId: `USR-${riderId}`, role: "rider", riderId });

function order(overrides: Partial<Order> = {}): Order {
  return {
    ...makeOrder({ status: "confirmed", merchantId: "MER-A", createdAt: new Date(NOW.getTime() - 10 * 60_000).toISOString() }),
    pickupOtp: "1111",
    deliveryOtp: "2222",
    deliveryAttempts: [],
    version: 1,
    ...overrides,
  };
}

type ActionInput = OrderAction extends infer A ? (A extends OrderAction ? Omit<A, "expectedVersion"> & { expectedVersion?: number } : never) : never;
function run(o: Order, caller: ActionCaller, action: ActionInput, riders: Rider[] = [], others: Order[] = []) {
  return applyOrderAction({ order: o, caller, riders, orders: [o, ...others], now: NOW }, { expectedVersion: o.version ?? 1, ...action } as OrderAction);
}
function errorOf(fn: () => unknown): OrderActionError {
  try {
    fn();
  } catch (e) {
    if (e instanceof OrderActionError) return e;
    throw e;
  }
  throw new Error("expected an OrderActionError");
}
const riders = () => [
  makeRider("RDR-NEAR"),
  makeRider("RDR-FAR", { currentLocation: { lat: 19.3, lng: 72.9 } }),
  makeRider("RDR-OFF", { status: "offline" }),
  makeRider("RDR-DEL", { hubId: "HUB-DEL01" }),
];
const live = (riderId: string, passedBy: string[] = []) => ({
  riderId, offeredAt: NOW.toISOString(), expiresAt: new Date(NOW.getTime() + OFFER_TTL_MS).toISOString(), passedBy,
});
const expired = (riderId: string, passedBy: string[] = []) => ({
  riderId, offeredAt: new Date(NOW.getTime() - 40_000).toISOString(), expiresAt: new Date(NOW.getTime() - 10_000).toISOString(), passedBy,
});

describe("admin offer to a chosen rider", () => {
  it("sends the 30-second offer, notifies the rider, adds an internal note and an audit entry", () => {
    const res = run(order(), ADMIN, { type: "offer", riderId: "RDR-FAR" }, riders());
    expect(res.order.status).toBe("confirmed");
    expect(res.order.offer?.riderId).toBe("RDR-FAR");
    expect(new Date(res.order.offer!.expiresAt).getTime() - NOW.getTime()).toBe(OFFER_TTL_MS);
    expect(res.notifications.some((n) => n.recipients?.some((r) => r.role === "rider" && r.riderId === "RDR-FAR"))).toBe(true);
    expect(res.events).toHaveLength(1);
    expect(res.events[0]).toMatchObject({ kind: "note", visibility: "internal", status: "confirmed" });
    expect(res.audit.map((a) => a.action)).toEqual(["order.offer"]);
    expect(res.order.version).toBe(2);
  });

  it("is for admins only", () => {
    expect(errorOf(() => run(order(), MERCHANT, { type: "offer", riderId: "RDR-FAR" }, riders())).code).toBe("FORBIDDEN");
  });

  it.each([
    ["offline", "RDR-OFF"],
    ["in another city", "RDR-DEL"],
  ])("refuses a rider who is %s", (_why, riderId) => {
    expect(errorOf(() => run(order(), ADMIN, { type: "offer", riderId }, riders())).code).toBe("RIDER_NOT_ELIGIBLE");
  });

  it("refuses a rider holding another live offer, and refuses while this order's offer is live", () => {
    const other = order({ id: "ORD-OTHER", offer: live("RDR-NEAR") });
    expect(errorOf(() => run(order(), ADMIN, { type: "offer", riderId: "RDR-NEAR" }, riders(), [other])).code).toBe("RIDER_NOT_ELIGIBLE");
    expect(errorOf(() => run(order({ offer: live("RDR-FAR") }), ADMIN, { type: "offer", riderId: "RDR-NEAR" }, riders())).code).toBe("OFFER_PENDING");
  });

  it("may ask again a rider who passed before; the rest of the pass list is kept", () => {
    const res = run(order({ offer: expired("RDR-FAR", ["RDR-NEAR"]) }), ADMIN, { type: "offer", riderId: "RDR-NEAR" }, riders());
    expect(res.order.offer?.riderId).toBe("RDR-NEAR");
    expect(res.order.offer?.passedBy).not.toContain("RDR-NEAR");
  });
});

describe("admin reassign", () => {
  const assigned = () => order({ status: "assigned", riderId: "RDR-NEAR" });
  const busy = () => [makeRider("RDR-NEAR", { status: "busy" }), makeRider("RDR-FAR"), makeRider("RDR-OFF", { status: "offline" })];

  it("moves the job before pickup, frees the old rider and audits it", () => {
    const res = run(assigned(), ADMIN, { type: "reassign", riderId: "RDR-FAR" }, busy());
    expect(res.order.status).toBe("assigned");
    expect(res.order.riderId).toBe("RDR-FAR");
    expect(res.riders.find((r) => r.id === "RDR-NEAR")?.status).toBe("available");
    expect(res.riders.find((r) => r.id === "RDR-FAR")?.status).toBe("busy");
    expect(res.audit[0]?.action).toBe("order.reassign");
    expect(res.notifications.some((n) => n.recipients?.some((r) => r.role === "rider" && r.riderId === "RDR-FAR"))).toBe(true);
  });

  it("refuses after pickup, the same rider, an unavailable rider, and non-admins", () => {
    expect(errorOf(() => run(order({ status: "pickedUp", riderId: "RDR-NEAR" }), ADMIN, { type: "reassign", riderId: "RDR-FAR" }, busy())).code).toBe("INVALID_TRANSITION");
    expect(errorOf(() => run(assigned(), ADMIN, { type: "reassign", riderId: "RDR-NEAR" }, busy())).code).toBe("SAME_RIDER");
    expect(errorOf(() => run(assigned(), ADMIN, { type: "reassign", riderId: "RDR-OFF" }, busy())).code).toBe("RIDER_UNAVAILABLE");
    expect(errorOf(() => run(assigned(), MERCHANT, { type: "reassign", riderId: "RDR-FAR" }, busy())).code).toBe("FORBIDDEN");
  });
});

describe("acknowledge and escalate", () => {
  const failed = () => order({ status: "failed", riderId: "RDR-NEAR", deliveryAttempts: [{ attempt: 1, at: NOW.toISOString(), reason: "customer_unavailable" }] });

  it("flags the order without changing its status, once", () => {
    const res = run(failed(), ADMIN, { type: "acknowledge" });
    expect(res.order.status).toBe("failed");
    expect(res.order.ops?.acknowledgedBy).toBe("USR-ADMIN");
    expect(res.order.version).toBe(2);
    expect(res.events[0]).toMatchObject({ kind: "note", visibility: "internal" });
    expect(res.audit[0]?.action).toBe("order.acknowledge");
    expect(errorOf(() => run(res.order, ADMIN, { type: "acknowledge" })).code).toBe("ALREADY_ACKNOWLEDGED");
  });

  it("escalates with a note that reaches the merchant only", () => {
    const res = run(failed(), ADMIN, { type: "escalate", note: "Customer called twice, please confirm address" });
    expect(res.order.status).toBe("failed");
    expect(res.order.ops?.escalationNote).toContain("Customer called");
    const n = res.notifications[0]!;
    expect(n.type).toBe("order_escalated");
    expect(n.recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }]);
    expect(res.audit[0]).toMatchObject({ action: "order.escalate", reason: "Customer called twice, please confirm address" });
  });

  it("requires a note to escalate, and is admin-only", () => {
    expect(orderActionSchema.safeParse({ type: "escalate", expectedVersion: 1, note: "" }).success).toBe(false);
    expect(orderActionSchema.safeParse({ type: "escalate", expectedVersion: 1 }).success).toBe(false);
    expect(errorOf(() => run(failed(), MERCHANT, { type: "acknowledge" })).code).toBe("FORBIDDEN");
  });
});

describe("audit coverage for offer answers", () => {
  it("records a rider accepting or declining an offer, attributed to the rider", () => {
    const accepted = run(order({ offer: live("RDR-NEAR") }), rider("RDR-NEAR"), { type: "accept-offer" }, riders());
    expect(accepted.audit[0]).toMatchObject({ action: "offer.accept", actorRole: "rider", actorUserId: "USR-RDR-NEAR" });
    const declined = run(order({ offer: live("RDR-NEAR") }), rider("RDR-NEAR"), { type: "decline-offer" }, riders());
    expect(declined.audit[0]).toMatchObject({ action: "offer.decline", actorRole: "rider" });
  });

  it("does not audit rider delivery steps (they are on the timeline)", () => {
    const res = run(order({ status: "assigned", riderId: "RDR-NEAR" }), rider("RDR-NEAR"), { type: "pickup", otp: "1111" }, riders());
    expect(res.audit).toEqual([]);
  });

  it("tells the merchant and admins when the last rider declines", () => {
    const res = run(order({ offer: live("RDR-FAR", ["RDR-NEAR"]) }), rider("RDR-FAR"), { type: "decline-offer" }, riders());
    const n = res.notifications.find((x) => x.type === "order_unassigned");
    expect(n?.recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }, { role: "admin" }]);
  });
});

describe("status notifications", () => {
  it("send failures and returns to the merchant and admins; other updates to the merchant", () => {
    const o = order();
    expect(onOrderStatusChange(o, "outForDelivery", "failed")?.recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }, { role: "admin" }]);
    expect(onOrderStatusChange(o, "failed", "rto")?.recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }, { role: "admin" }]);
    expect(onOrderStatusChange(o, "inTransit", "outForDelivery")?.recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }]);
    expect(onOrderStatusChange(o, "pickedUp", "inTransit")).toBeNull();
  });
});

describe("offer expiry", () => {
  it("passes the job to the next eligible rider, once", () => {
    const o = order({ offer: expired("RDR-NEAR") });
    expect(hasUnhandledExpiredOffer(o, NOW.getTime())).toBe(true);
    const res = expireOffer(o, riders(), [o], NOW)!;
    expect(res.nextRiderId).toBe("RDR-FAR");
    expect(res.order.offer).toMatchObject({ riderId: "RDR-FAR", passedBy: ["RDR-NEAR"] });
    expect(res.order.version).toBe(2);
    expect(res.audit[0]).toMatchObject({ action: "offer.expire", actorRole: "system" });
    expect(res.events[0]).toMatchObject({ kind: "note", visibility: "internal" });
    // The new offer is live, so a second sweep does nothing.
    expect(expireOffer(res.order, riders(), [res.order], NOW)).toBeNull();
  });

  it("closes the offer and tells the merchant and admins when nobody is left", () => {
    const o = order({ offer: expired("RDR-FAR", ["RDR-NEAR"]) });
    const res = expireOffer(o, riders(), [o], NOW)!;
    expect(res.nextRiderId).toBeUndefined();
    expect(res.order.offer?.passedBy).toEqual(["RDR-NEAR", "RDR-FAR"]);
    expect(res.notifications[0]?.type).toBe("order_unassigned");
    expect(hasUnhandledExpiredOffer(res.order, NOW.getTime())).toBe(false);
    expect(expireOffer(res.order, riders(), [res.order], NOW)).toBeNull();
  });

  it("ignores live offers, accepted orders and orders without offers", () => {
    expect(expireOffer(order({ offer: live("RDR-NEAR") }), riders(), [], NOW)).toBeNull();
    expect(expireOffer(order({ status: "assigned", riderId: "RDR-NEAR", offer: expired("RDR-NEAR") }), riders(), [], NOW)).toBeNull();
    expect(expireOffer(order(), riders(), [], NOW)).toBeNull();
  });

  it("schedules the next sweep at the earliest pending expiry", () => {
    const soon = order({ id: "A", offer: { ...live("RDR-NEAR"), expiresAt: new Date(NOW.getTime() + 5_000).toISOString() } });
    const later = order({ id: "B", offer: live("RDR-FAR") });
    const handled = order({ id: "C", offer: expired("RDR-X", ["RDR-X"]) });
    expect(nextOfferExpiry([later, soon, handled], NOW.getTime())).toBe(NOW.getTime() + 5_000);
    expect(nextOfferExpiry([handled], NOW.getTime())).toBeUndefined();
  });
});

describe("operations notes on the timeline", () => {
  const events = [
    { id: "E1", orderId: "O", status: "confirmed" as const, timestamp: new Date(NOW.getTime() - 3000).toISOString(), description: "Order confirmed" },
    { id: "E2", orderId: "O", status: "confirmed" as const, timestamp: new Date(NOW.getTime() - 2000).toISOString(), description: "Offer sent to rider Ravi by admin", visibility: "internal" as const, kind: "note" as const },
  ];

  it("are shown to merchants and admins, never to customers or riders", () => {
    const o = { status: "confirmed" as const, createdAt: new Date(NOW.getTime() - 5000).toISOString() };
    expect(buildTimeline(o, events, { audience: "admin" }).some((e) => e.kind === "note")).toBe(true);
    expect(buildTimeline(o, events, { audience: "merchant" }).some((e) => e.kind === "note")).toBe(true);
    for (const audience of ["public", "rider"] as const) {
      const entries = buildTimeline(o, events, { audience });
      expect(entries.some((e) => e.kind === "note")).toBe(false);
      expect(JSON.stringify(entries)).not.toContain("Ravi");
    }
  });

  it("never become the current step", () => {
    const o = { status: "confirmed" as const, createdAt: new Date(NOW.getTime() - 5000).toISOString() };
    const entries = buildTimeline(o, events, { audience: "admin" });
    expect(entries.find((e) => e.state === "current")?.kind).toBe("confirmed");
  });
});

describe("staff ETA and SLA", () => {
  it("uses the assigned rider's live position, and ignores other riders and unreported positions", () => {
    const o = order({ status: "outForDelivery", riderId: "RDR-NEAR", promisedBy: new Date(NOW.getTime() + 3 * 3600_000).toISOString() });
    const liveFix = makeRider("RDR-NEAR", { currentLocation: { lat: 19.1, lng: 72.8 }, locationUpdatedAt: NOW.toISOString() });
    expect(staffEtaAndSla(o, liveFix, NOW).eta.confidence).toBe("high");
    expect(staffEtaAndSla(o, makeRider("RDR-NEAR"), NOW).eta.confidence).toBe("medium");
    expect(staffEtaAndSla(o, { ...liveFix, id: "RDR-OTHER" }, NOW).eta.confidence).toBe("medium");
  });

  it("judges a delivered order by deliveredAt", () => {
    const o = order({ status: "delivered", promisedBy: new Date(NOW.getTime() - 60_000).toISOString(), deliveredAt: new Date(NOW.getTime() - 120_000).toISOString(), updatedAt: NOW.toISOString() });
    expect(staffEtaAndSla(o, undefined, NOW).sla.state).toBe("on_time");
  });
});

describe("exception queue", () => {
  const merchants = [{ id: "MER-A", name: "A", businessName: "Alpha Ltd", email: "a@x.test", phone: "1", address: order().pickupAddress, plan: "growth" as const, status: "active" as const, category: "x", createdAt: NOW.toISOString() }];
  const attempt = (n: number) => ({ attempt: n, at: new Date(NOW.getTime() - (10 - n) * 60_000).toISOString(), reason: "customer_unavailable" as const });
  const queue = (orders: Order[], notifications: Notification[] = []) => buildExceptionQueue({ orders, riders: riders(), merchants, notifications, now: NOW });

  it("lists each problem order once, most severe first", () => {
    const onTrack = order({ id: "OK", status: "assigned", riderId: "RDR-NEAR", promisedBy: new Date(NOW.getTime() + 5 * 3600_000).toISOString() });
    const maxed = order({ id: "MAX", status: "failed", deliveryAttempts: [attempt(1), attempt(2), attempt(3)], promisedBy: new Date(NOW.getTime() + 3600_000).toISOString() });
    const failedOnce = order({ id: "F1", status: "failed", deliveryAttempts: [attempt(1)], promisedBy: new Date(NOW.getTime() + 3600_000).toISOString() });
    const late = order({ id: "LATE", status: "inTransit", riderId: "RDR-FAR", promisedBy: new Date(NOW.getTime() - 90 * 60_000).toISOString() });
    const unassigned = order({ id: "UN", promisedBy: new Date(NOW.getTime() + 5 * 3600_000).toISOString() });
    const noTaker = order({ id: "NT", offer: expired("RDR-X", ["RDR-X"]), promisedBy: new Date(NOW.getTime() + 5 * 3600_000).toISOString() });
    const pending = order({ id: "PEND", offer: live("RDR-NEAR"), promisedBy: new Date(NOW.getTime() + 5 * 3600_000).toISOString() });
    const items = queue([onTrack, maxed, failedOnce, late, unassigned, noTaker, pending]);
    const ids = items.map((i) => i.orderId);
    expect(ids).not.toContain("OK");
    expect(ids).not.toContain("PEND");
    expect(items[0]?.severity).toBe("critical");
    expect(items.find((i) => i.orderId === "MAX")).toMatchObject({ kind: "max_attempts", severity: "critical", merchantName: "Alpha Ltd" });
    expect(items.find((i) => i.orderId === "F1")).toMatchObject({ kind: "failed_attempt", severity: "high", attempts: 1 });
    expect(items.find((i) => i.orderId === "LATE")).toMatchObject({ kind: "sla_breached", severity: "critical" });
    expect(items.find((i) => i.orderId === "UN")?.kind).toBe("unassigned");
    expect(items.find((i) => i.orderId === "NT")?.kind).toBe("offer_expired");
    const rank = { critical: 0, high: 1, medium: 2, low: 3 };
    expect(items.map((i) => rank[i.severity])).toEqual([...items.map((i) => rank[i.severity])].sort((a, b) => a - b));
  });

  it(`includes recent returns and customer reports, and carries the acknowledge/escalate flags`, () => {
    const rto = order({ id: "RTO", status: "rto", updatedAt: NOW.toISOString(), deliveryAttempts: [attempt(1), attempt(2), attempt(3)] });
    const oldRto = order({ id: "OLD", status: "rto", updatedAt: new Date(NOW.getTime() - 30 * 86_400_000).toISOString() });
    const reported = order({ id: "REP", status: "delivered", deliveredAt: NOW.toISOString(), ops: { acknowledgedAt: NOW.toISOString(), escalatedAt: NOW.toISOString(), escalationNote: "x" } });
    const report: Notification = { id: "N1", type: "customer_report", title: "Delivery delayed", body: "", entityId: "REP", entityType: "order", createdAt: NOW.toISOString() };
    const items = queue([rto, oldRto, reported], [report]);
    expect(items.find((i) => i.orderId === "RTO")?.kind).toBe("rto");
    expect(items.some((i) => i.orderId === "OLD")).toBe(false);
    expect(items.find((i) => i.orderId === "REP")).toMatchObject({ kind: "customer_report", acknowledged: true, escalated: true });
  });

  it(`flags ${MAX_DELIVERY_ATTEMPTS} failed attempts as critical even before the promise passes`, () => {
    const o = order({ status: "failed", deliveryAttempts: [attempt(1), attempt(2), attempt(3)], promisedBy: new Date(NOW.getTime() + 5 * 3600_000).toISOString() });
    expect(queue([o])[0]?.severity).toBe("critical");
  });
});

describe("rider day summary", () => {
  const task = (over: Partial<RiderTaskView>): RiderTaskView => ({
    orderId: Math.random().toString(36), awb: "SYN1", status: "assigned", serviceType: "instant", stage: "pickup",
    pickup: { businessName: "B", address: order().pickupAddress },
    dropoff: { customerName: "C", customerPhoneMasked: "+91 98•••••210", address: order().deliveryAddress },
    itemCount: 1, weightGrams: 500, attempts: 0, version: 1, updatedAt: NOW.toISOString(), ...over,
  });

  it("counts today's work and picks the drop-off already under way as the active trip", () => {
    const tasks = [
      task({ orderId: "P1", promisedBy: new Date(NOW.getTime() + 3600_000).toISOString() }),
      task({ orderId: "D1", status: "inTransit", stage: "dropoff" }),
      task({ orderId: "D2", status: "outForDelivery", stage: "dropoff" }),
      task({ orderId: "OK", status: "delivered", stage: "done", deliveredAt: NOW.toISOString() }),
      task({ orderId: "OLD", status: "delivered", stage: "done", deliveredAt: new Date(NOW.getTime() - 3 * 86_400_000).toISOString() }),
      task({ orderId: "F", status: "failed", stage: "done", lastAttempt: { at: NOW.toISOString(), reason: "customer_unavailable", byYou: true } }),
      task({ orderId: "OFF", status: "confirmed", stage: "offer", offerExpiresAt: new Date(NOW.getTime() + 10_000).toISOString() }),
      task({ orderId: "GONE", status: "confirmed", stage: "offer", offerExpiresAt: new Date(NOW.getTime() - 1).toISOString() }),
    ];
    const s = riderDaySummary(tasks, NOW);
    expect(s.offers.map((t) => t.orderId)).toEqual(["OFF"]);
    expect(s).toMatchObject({ pendingPickups: 1, pendingDrops: 2, deliveredToday: 1, failedToday: 1, deliveredTotal: 2, failedTotal: 1 });
    expect(s.activeTrip?.orderId).toBe("D2");
    expect(s.successRate).toBeCloseTo(66.7, 1);
    expect(filterRiderTasks(tasks, "failed").map((t) => t.orderId)).toEqual(["F"]);
    expect(filterRiderTasks(tasks, "active")).toHaveLength(3);
    expect(sortRiderTasks(filterRiderTasks(tasks, "active"), "promise")[0]?.orderId).toBe("P1");
  });

  it("has no success rate before anything is finished", () => {
    expect(riderDaySummary([], NOW)).toMatchObject({ successRate: null, activeTrip: null, pendingPickups: 0 });
  });
});
