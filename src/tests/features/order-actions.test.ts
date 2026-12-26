import { describe, it, expect } from "vitest";
import { type Order, type Rider, OFFER_TTL_MS, MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { applyOrderAction, OrderActionError, type ActionCaller } from "@/features/orders/actions";
import { type OrderAction } from "@/lib/validations/order-action";
import { makeOrder, makeRider } from "../fixtures/analytics-orders";

const NOW = new Date(2026, 11, 25, 12, 0);
const MERCHANT: ActionCaller = { userId: "USR-M", role: "merchant", merchantId: "MER-A" };
const OTHER_MERCHANT: ActionCaller = { userId: "USR-X", role: "merchant", merchantId: "MER-B" };
const ADMIN: ActionCaller = { userId: "USR-ADMIN", role: "admin" };
const riderCaller = (riderId: string): ActionCaller => ({ userId: `USR-${riderId}`, role: "rider", riderId });

function order(overrides: Partial<Order> = {}): Order {
  return {
    ...makeOrder({ status: "created", merchantId: "MER-A" }),
    pickupOtp: "1111",
    deliveryOtp: "2222",
    deliveryAttempts: [],
    version: 1,
    ...overrides,
  };
}

/** An action whose expected version defaults to the order's current one. Distributes over the union. */
type ActionInput = OrderAction extends infer A ? (A extends OrderAction ? Omit<A, "expectedVersion"> & { expectedVersion?: number } : never) : never;

function run(o: Order, caller: ActionCaller, action: ActionInput, riders: Rider[] = [], others: Order[] = []) {
  const full = { expectedVersion: o.version ?? 1, ...action } as OrderAction;
  return applyOrderAction({ order: o, caller, riders, orders: [o, ...others], now: NOW }, full);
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

const liveOffer = (riderId: string, passedBy: string[] = []) => ({
  riderId,
  offeredAt: NOW.toISOString(),
  expiresAt: new Date(NOW.getTime() + OFFER_TTL_MS).toISOString(),
  passedBy,
});
const expiredOffer = (riderId: string) => ({
  riderId,
  offeredAt: new Date(NOW.getTime() - 60_000).toISOString(),
  expiresAt: new Date(NOW.getTime() - 1).toISOString(),
  passedBy: [],
});

describe("who may act on an order", () => {
  it("hides another merchant's order as not found", () => {
    expect(errorOf(() => run(order(), OTHER_MERCHANT, { type: "confirm" })).status).toBe(404);
  });

  it("hides an order from a rider who is neither assigned nor offered it", () => {
    expect(errorOf(() => run(order({ status: "assigned", riderId: "RDR-A" }), riderCaller("RDR-B"), { type: "pickup", otp: "1111" })).status).toBe(404);
  });

  it.each(["pickup", "start-transit", "out-for-delivery", "deliver", "fail"] as const)(
    "refuses a merchant the rider step %s",
    (type) => {
      const o = order({ status: "assigned", riderId: "RDR-A" });
      const action = type === "pickup" || type === "deliver" ? { type, otp: "1111" } : type === "fail" ? { type, reason: "customer_unavailable" as const } : { type };
      const e = errorOf(() => run(o, MERCHANT, action as ActionInput));
      expect(e.code).toBe("FORBIDDEN");
      expect(e.status).toBe(403);
    },
  );

  it("refuses a merchant direct assignment (admins only)", () => {
    const o = order({ status: "confirmed" });
    expect(errorOf(() => run(o, MERCHANT, { type: "assign", riderId: "RDR-A" }, [makeRider("RDR-A")])).code).toBe("FORBIDDEN");
  });

  it("refuses an assigned rider merchant actions such as cancel", () => {
    const o = order({ status: "assigned", riderId: "RDR-A" });
    expect(errorOf(() => run(o, riderCaller("RDR-A"), { type: "cancel" })).code).toBe("FORBIDDEN");
  });
});

describe("versions and transitions", () => {
  it("rejects an action based on an old version", () => {
    const o = order({ version: 4 });
    const e = errorOf(() => run(o, MERCHANT, { type: "confirm", expectedVersion: 3 }));
    expect(e.code).toBe("STALE_VERSION");
    expect(e.status).toBe(409);
  });

  it("bumps the version and timestamp on every success", () => {
    const { order: next } = run(order({ version: 7 }), MERCHANT, { type: "confirm" });
    expect(next.version).toBe(8);
    expect(next.updatedAt).toBe(NOW.toISOString());
    expect(next.status).toBe("confirmed");
  });

  it("refuses transitions the state machine does not allow", () => {
    expect(errorOf(() => run(order({ status: "delivered" }), MERCHANT, { type: "cancel" })).code).toBe("INVALID_TRANSITION");
    expect(errorOf(() => run(order({ status: "created" }), MERCHANT, { type: "rto" })).code).toBe("INVALID_TRANSITION");
  });

  it("emits one tracking event and a merchant notification per transition", () => {
    const { events, notifications } = run(order({ status: "confirmed" }), MERCHANT, { type: "cancel" });
    expect(events.map((e) => e.status)).toEqual(["cancelled"]);
    expect(notifications.every((n) => n.recipients?.some((r) => r.role === "merchant" && r.merchantId === "MER-A"))).toBe(true);
  });
});

describe("rider offers", () => {
  const riders = () => [
    makeRider("RDR-NEAR", { currentLocation: { lat: 19.1, lng: 72.8 } }),
    makeRider("RDR-FAR", { currentLocation: { lat: 19.3, lng: 72.9 } }),
    makeRider("RDR-OFF", { status: "offline" }),
    makeRider("RDR-DEL", { hubId: "HUB-DEL01" }),
  ];

  it("offers the nearest available rider in the pickup city for 30 seconds", () => {
    const { order: next, notifications } = run(order({ status: "confirmed" }), MERCHANT, { type: "request-rider" }, riders());
    expect(next.offer?.riderId).toBe("RDR-NEAR");
    expect(new Date(next.offer!.expiresAt).getTime() - NOW.getTime()).toBe(OFFER_TTL_MS);
    expect(next.status).toBe("confirmed");
    expect(notifications.some((n) => n.recipients?.some((r) => r.role === "rider" && r.riderId === "RDR-NEAR"))).toBe(true);
  });

  it("won't send a second offer while one is live", () => {
    const o = order({ status: "confirmed", offer: liveOffer("RDR-NEAR") });
    expect(errorOf(() => run(o, MERCHANT, { type: "request-rider" }, riders())).code).toBe("OFFER_PENDING");
  });

  it("moves to the next rider when the offered rider declines", () => {
    const o = order({ status: "confirmed", offer: liveOffer("RDR-NEAR") });
    const { order: next } = run(o, riderCaller("RDR-NEAR"), { type: "decline-offer" }, riders());
    expect(next.offer?.riderId).toBe("RDR-FAR");
    expect(next.offer?.passedBy).toContain("RDR-NEAR");
  });

  it("counts an expired offer as a pass and re-offers to the next rider", () => {
    const o = order({ status: "confirmed", offer: expiredOffer("RDR-NEAR") });
    const { order: next } = run(o, MERCHANT, { type: "request-rider" }, riders());
    expect(next.offer?.riderId).toBe("RDR-FAR");
    expect(next.offer?.passedBy).toEqual(["RDR-NEAR"]);
  });

  it("reports when nobody is left to ask", () => {
    const o = order({ status: "confirmed", offer: { ...liveOffer("RDR-FAR"), passedBy: ["RDR-NEAR"] } });
    const { order: next } = run(o, riderCaller("RDR-FAR"), { type: "decline-offer" }, riders());
    expect(new Date(next.offer!.expiresAt).getTime()).toBeLessThanOrEqual(NOW.getTime());
    expect(errorOf(() => run(next, MERCHANT, { type: "request-rider" }, riders())).code).toBe("NO_RIDER_AVAILABLE");
  });

  it("skips a rider who is holding another live offer", () => {
    const busyElsewhere = order({ id: "ORD-OTHER", status: "confirmed", offer: liveOffer("RDR-NEAR") });
    const { order: next } = run(order({ status: "confirmed" }), MERCHANT, { type: "request-rider" }, riders(), [busyElsewhere]);
    expect(next.offer?.riderId).toBe("RDR-FAR");
  });

  it("assigns the order to the rider who accepts and marks them busy", () => {
    const o = order({ status: "confirmed", offer: liveOffer("RDR-NEAR") });
    const res = run(o, riderCaller("RDR-NEAR"), { type: "accept-offer" }, riders());
    expect(res.order.status).toBe("assigned");
    expect(res.order.riderId).toBe("RDR-NEAR");
    expect(res.order.offer).toBeUndefined();
    expect(res.riders.find((r) => r.id === "RDR-NEAR")?.status).toBe("busy");
  });

  it("refuses acceptance once the offer has expired", () => {
    const o = order({ status: "confirmed", offer: expiredOffer("RDR-NEAR") });
    expect(errorOf(() => run(o, riderCaller("RDR-NEAR"), { type: "accept-offer" }, riders())).code).toBe("OFFER_EXPIRED");
  });

  it("lets an admin assign directly, but only to an available rider, and audits it", () => {
    const o = order({ status: "confirmed" });
    expect(errorOf(() => run(o, ADMIN, { type: "assign", riderId: "RDR-OFF" }, riders())).code).toBe("RIDER_UNAVAILABLE");
    const res = run(o, ADMIN, { type: "assign", riderId: "RDR-FAR" }, riders());
    expect(res.order.riderId).toBe("RDR-FAR");
    expect(res.audit.map((a) => a.action)).toEqual(["order.assign"]);
  });
});

describe("pickup and delivery", () => {
  const assigned = () => order({ status: "assigned", riderId: "RDR-A" });
  const rider = [makeRider("RDR-A", { status: "busy" })];

  it("needs the pickup code to confirm pickup", () => {
    expect(errorOf(() => run(assigned(), riderCaller("RDR-A"), { type: "pickup", otp: "9999" }, rider)).code).toBe("INVALID_OTP");
    const { order: next } = run(assigned(), riderCaller("RDR-A"), { type: "pickup", otp: "1111" }, rider);
    expect(next.status).toBe("pickedUp");
    expect(next.pickedUpAt).toBe(NOW.toISOString());
  });

  it("needs the customer's delivery code, records proof, and frees the rider", () => {
    const o = order({ status: "outForDelivery", riderId: "RDR-A" });
    expect(errorOf(() => run(o, riderCaller("RDR-A"), { type: "deliver", otp: "1111" }, rider)).code).toBe("INVALID_OTP");
    const res = run(o, riderCaller("RDR-A"), { type: "deliver", otp: "2222" }, rider);
    expect(res.order.status).toBe("delivered");
    expect(res.order.deliveredAt).toBe(NOW.toISOString());
    expect(res.order.proofOfDelivery).toEqual({ method: "otp", at: NOW.toISOString(), riderId: "RDR-A" });
    expect(res.riders[0]).toMatchObject({ id: "RDR-A", status: "available", deliveriesToday: 1 });
  });

  it("keeps a rider busy while they still carry another job", () => {
    const o = order({ status: "outForDelivery", riderId: "RDR-A" });
    const other = order({ id: "ORD-2ND", status: "inTransit", riderId: "RDR-A" });
    const res = run(o, riderCaller("RDR-A"), { type: "deliver", otp: "2222" }, rider, [other]);
    expect(res.riders[0]?.status).toBe("busy");
  });

  it("cannot deliver twice", () => {
    const o = order({ status: "outForDelivery", riderId: "RDR-A" });
    const first = run(o, riderCaller("RDR-A"), { type: "deliver", otp: "2222" }, rider);
    // Retrying with the version the rider had loaded is stale…
    expect(errorOf(() => run(first.order, riderCaller("RDR-A"), { type: "deliver", otp: "2222", expectedVersion: 1 }, rider)).code).toBe("STALE_VERSION");
    // …and even with the new version, a delivered order can't be delivered again.
    expect(errorOf(() => run(first.order, riderCaller("RDR-A"), { type: "deliver", otp: "2222" }, rider)).code).toBe("INVALID_TRANSITION");
  });
});

describe("failed attempts, reattempts and return to origin", () => {
  const rider = [makeRider("RDR-A", { status: "busy" })];

  it("records each failed attempt with its reason", () => {
    const o = order({ status: "outForDelivery", riderId: "RDR-A" });
    const res = run(o, riderCaller("RDR-A"), { type: "fail", reason: "address_issue", note: "Gate locked" }, rider);
    expect(res.order.status).toBe("failed");
    expect(res.order.deliveryAttempts).toEqual([
      { attempt: 1, at: NOW.toISOString(), reason: "address_issue", note: "Gate locked", riderId: "RDR-A" },
    ]);
    expect(res.events[0]?.reason).toBe("address_issue");
    expect(res.riders[0]?.status).toBe("available");
  });

  it("lets the merchant reattempt below the limit", () => {
    const o = order({
      status: "failed",
      riderId: "RDR-A",
      deliveryAttempts: [{ attempt: 1, at: NOW.toISOString(), reason: "customer_unavailable" }],
    });
    const res = run(o, MERCHANT, { type: "reattempt" }, [makeRider("RDR-A")]);
    expect(res.order.status).toBe("outForDelivery");
    expect(res.order.riderId).toBe("RDR-A");
    expect(res.audit).toEqual([]);
  });

  const exhausted = () =>
    order({
      status: "failed",
      riderId: "RDR-A",
      deliveryAttempts: Array.from({ length: MAX_DELIVERY_ATTEMPTS }, (_, i) => ({
        attempt: i + 1,
        at: NOW.toISOString(),
        reason: "customer_unavailable" as const,
      })),
    });

  it(`stops the merchant after ${MAX_DELIVERY_ATTEMPTS} attempts`, () => {
    expect(errorOf(() => run(exhausted(), MERCHANT, { type: "reattempt" }, [makeRider("RDR-A")])).code).toBe("MAX_ATTEMPTS_REACHED");
  });

  it("lets an admin override the limit only with a reason, and audits the override", () => {
    expect(errorOf(() => run(exhausted(), ADMIN, { type: "reattempt" }, [makeRider("RDR-A")])).code).toBe("OVERRIDE_REQUIRED");
    const res = run(exhausted(), ADMIN, { type: "reattempt", override: true, overrideReason: "Customer called to reschedule" }, [makeRider("RDR-A")]);
    expect(res.order.status).toBe("outForDelivery");
    expect(res.audit).toHaveLength(1);
    expect(res.audit[0]).toMatchObject({ action: "order.reattempt_override", actorUserId: "USR-ADMIN", reason: "Customer called to reschedule", entityId: res.order.id });
  });

  it("sends the package back to origin", () => {
    const { order: next } = run(exhausted(), MERCHANT, { type: "rto" });
    expect(next.status).toBe("rto");
  });
});

describe("cancellation", () => {
  it("frees an assigned rider and clears any offer", () => {
    const o = order({ status: "assigned", riderId: "RDR-A" });
    const res = run(o, MERCHANT, { type: "cancel" }, [makeRider("RDR-A", { status: "busy" })]);
    expect(res.order.status).toBe("cancelled");
    expect(res.riders[0]?.status).toBe("available");
  });

  it("withdraws a live offer", () => {
    const o = order({ status: "confirmed", offer: liveOffer("RDR-A") });
    expect(run(o, MERCHANT, { type: "cancel" }).order.offer).toBeUndefined();
  });

  it("audits admin cancellations but not merchant ones", () => {
    expect(run(order({ status: "confirmed" }), MERCHANT, { type: "cancel" }).audit).toEqual([]);
    expect(run(order({ status: "confirmed" }), ADMIN, { type: "cancel" }).audit.map((a) => a.action)).toEqual(["order.cancel"]);
  });
});
