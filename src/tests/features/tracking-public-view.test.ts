import { describe, it, expect } from "vitest";
import { type Order, type Rider, type TrackingEvent } from "@/lib/types";
import {
  isTrackingLinkExpired,
  maskPinCode,
  publicStage,
  toPublicShipmentSummary,
  toPublicTrackingView,
} from "@/features/tracking/public-view";
import { etaDisplay, progressSteps, relativeTime } from "@/features/tracking/public-presentation";
import { addMinutes, makeOrder, makeRider } from "../fixtures/analytics-orders";

const NOW = new Date("2026-12-26T12:00:00Z");
const ago = (m: number) => new Date(NOW.getTime() - m * 60_000).toISOString();

function order(status: Order["status"], extra: Partial<Order> = {}): Order {
  const base = makeOrder({ status, createdAt: ago(120), riderId: "RDR-1", serviceType: "sameDay" });
  return {
    ...base,
    updatedAt: ago(5),
    version: 1,
    trackingToken: "a".repeat(32),
    deliveryOtp: "2222",
    customer: { name: "Asha Verma", phone: "+919876543210" },
    deliveryAttempts: [],
    promisedBy: addMinutes(base.createdAt, 480),
    deliveredAt: status === "delivered" ? ago(5) : undefined,
    ...extra,
  };
}

const ev = (o: Order, status: Order["status"], minutesAgo: number, reason?: TrackingEvent["reason"]): TrackingEvent => ({
  id: `TRK-${status}-${minutesAgo}`,
  orderId: o.id,
  status,
  timestamp: ago(minutesAgo),
  description: `Secret internal description ${status}`,
  reason,
});

const path = (o: Order, upTo: Order["status"][]) => upTo.map((s, i) => ev(o, s, 110 - i * 10));
const fullPath: Order["status"][] = ["created", "confirmed", "assigned", "pickedUp", "inTransit", "outForDelivery"];
const rider = (extra: Partial<Rider> = {}) => makeRider("RDR-1", { name: "Ravi Kumar", currentLocation: { lat: 19.105, lng: 72.85 }, ...extra });

function view(o: Order, events: TrackingEvent[], r?: Rider) {
  return toPublicTrackingView(o, events, { merchantName: "Veda Naturals", rider: r, now: NOW });
}

describe("public stages and notices", () => {
  it("delivered: every step complete, no countdown, no destination pin", () => {
    const o = order("delivered");
    const v = view(o, [...path(o, fullPath), ev(o, "delivered", 5)], rider());
    expect(v.stage).toBe("delivered");
    expect(v.deliveredAt).toBe(o.deliveredAt);
    expect(progressSteps(v).every((s) => s.state === "completed")).toBe(true);
    expect(etaDisplay(v, NOW)).toEqual({ kind: "delivered", at: o.deliveredAt });
    expect(v.map.destinationArea).toBeUndefined();
    expect(v.rider).toBeUndefined();
    expect(v.deliveryCodeAvailable).toBe(false);
  });

  it("cancelled: ends on a cancelled step and shows no estimate", () => {
    const o = order("cancelled", { riderId: undefined });
    const v = view(o, [...path(o, ["created", "confirmed"]), ev(o, "cancelled", 20)]);
    expect(v.notices).toContain("cancelled");
    const steps = progressSteps(v);
    expect(steps.at(-1)).toMatchObject({ key: "cancelled", state: "failed" });
    expect(steps.some((s) => s.state === "upcoming")).toBe(false);
    expect(etaDisplay(v, NOW).kind).toBe("none");
  });

  it("failed attempt: marks the delivery step failed, counts attempts, hides the reason", () => {
    const o = order("failed", { deliveryAttempts: [{ attempt: 1, at: ago(15), reason: "customer_unavailable", riderId: "RDR-1" }] });
    const v = view(o, [...path(o, fullPath), ev(o, "failed", 15, "customer_unavailable")], rider());
    expect(v.stage).toBe("attempt_failed");
    expect(v.notices).toContain("attempt_failed");
    expect(v.attempts).toEqual({ failed: 1, max: 3 });
    expect(progressSteps(v)[4]).toMatchObject({ state: "failed", label: "Delivery attempt failed" });
    expect(JSON.stringify(v)).not.toMatch(/customer_unavailable|Customer unavailable|Secret internal/);
  });

  it("third failed attempt: says no attempts are left", () => {
    const attempts = [1, 2, 3].map((n) => ({ attempt: n, at: ago(60 - n), reason: "address_issue" as const, riderId: "RDR-1" }));
    const v = view(order("failed", { deliveryAttempts: attempts }), []);
    expect(v.notices).toContain("max_attempts_reached");
  });

  it("reattempt: out for delivery again, with the attempt number", () => {
    const o = order("outForDelivery", { deliveryAttempts: [{ attempt: 1, at: ago(40), reason: "customer_unavailable", riderId: "RDR-1" }] });
    const v = view(o, [...path(o, fullPath), ev(o, "failed", 40), ev(o, "outForDelivery", 10)], rider());
    expect(v.stage).toBe("reattempt_out_for_delivery");
    expect(v.notices).toContain("reattempt_scheduled");
    expect(v.timeline.some((e) => e.kind === "reattempt")).toBe(true);
    expect(progressSteps(v)[4]).toMatchObject({ state: "current", label: "Out for delivery again" });
  });

  it("returned (RTO): ends on a returned step", () => {
    const o = order("rto");
    const v = view(o, [...path(o, fullPath), ev(o, "failed", 30), ev(o, "rto", 10)]);
    expect(v.stage).toBe("returned");
    expect(v.notices).toContain("returned");
    expect(progressSteps(v).at(-1)).toMatchObject({ key: "rto", label: "Returned to seller", state: "failed" });
    expect(etaDisplay(v, NOW).kind).toBe("none");
  });

  it("in transit: the next step is current", () => {
    const o = order("inTransit");
    const steps = progressSteps(view(o, path(o, fullPath.slice(0, 5)), rider()));
    expect(steps.map((s) => s.state)).toEqual(["completed", "completed", "completed", "completed", "current", "upcoming"]);
  });

  it("maps every status to a stage", () => {
    const statuses: Order["status"][] = ["created", "confirmed", "assigned", "pickedUp", "inTransit", "outForDelivery", "delivered", "failed", "rto", "cancelled"];
    expect(statuses.map((s) => publicStage(order(s)))).toEqual([
      "placed", "confirmed", "pickup_scheduled", "picked_up", "in_transit", "out_for_delivery", "delivered", "attempt_failed", "returned", "cancelled",
    ]);
  });
});

describe("location and ETA", () => {
  it("out for delivery with no fix time: no rider position, flagged unavailable", () => {
    const v = view(order("outForDelivery"), [], rider());
    expect(v.map.rider).toBeUndefined();
    expect(v.map.riderLocationUnavailable).toBe(true);
  });

  it("out for delivery with a fresh fix: position, progress and a high-confidence estimate", () => {
    const v = view(order("outForDelivery"), [], rider({ locationUpdatedAt: ago(1) }));
    expect(v.map.rider).toMatchObject({ position: { lat: 19.105, lng: 72.85 }, stale: false });
    expect(v.eta.confidence).toBe("high");
    expect(etaDisplay(v, NOW).kind).toMatch(/countdown|arriving/);
  });

  it("ignores an unusable position", () => {
    const v = view(order("outForDelivery"), [], rider({ currentLocation: { lat: 0, lng: 0 }, locationUpdatedAt: ago(1) }));
    expect(v.map.rider).toBeUndefined();
  });

  it("ignores a rider who isn't assigned to the order", () => {
    const other = makeRider("RDR-9", { name: "Other Person", currentLocation: { lat: 19.2, lng: 72.9 }, locationUpdatedAt: ago(1) });
    const v = view(order("outForDelivery"), [], other);
    expect(v.rider).toBeUndefined();
    expect(v.map.rider).toBeUndefined();
  });

  it("shows no estimate when the source data is unusable", () => {
    const o = order("confirmed", { createdAt: "not a date", promisedBy: undefined, riderId: undefined });
    const v = view(o, []);
    const shown = etaDisplay(v, NOW);
    if (v.eta.kind !== "estimate") expect(shown).toEqual({ kind: "none", reason: "insufficient" });
    else expect(Number.isFinite(new Date(v.eta.arrivalAt ?? "").getTime())).toBe(true);
    expect(etaDisplay({ ...v, eta: { kind: "unavailable", simulated: true } }, NOW)).toEqual({ kind: "none", reason: "insufficient" });
  });

  it("never counts below zero: a passed estimate reads as arriving", () => {
    const v = view(order("outForDelivery"), [], rider({ locationUpdatedAt: ago(1) }));
    const late = { ...v, eta: { ...v.eta, kind: "estimate" as const, arrivalAt: ago(10) } };
    expect(etaDisplay(late, NOW).kind).toBe("arriving");
  });
});

describe("privacy helpers", () => {
  it("masks PIN codes and rounds the destination to about a kilometre", () => {
    expect(maskPinCode("400069")).toBe("4000XX");
    const v = view(order("inTransit", { deliveryAddress: { ...order("inTransit").deliveryAddress, lat: 19.12345, lng: 72.87654 } }), []);
    expect(v.map.destinationArea).toEqual({ lat: 19.12, lng: 72.88 });
  });

  it("replaces internal event IDs in the timeline", () => {
    const o = order("inTransit");
    const v = view(o, path(o, fullPath.slice(0, 5)));
    expect(v.timeline.every((e) => !e.id.startsWith("TRK-"))).toBe(true);
  });

  it("summaries carry only public fields", () => {
    const s = toPublicShipmentSummary(order("inTransit"), "Veda Naturals");
    expect(Object.keys(s ?? {}).sort()).toEqual(["awb", "city", "merchantName", "orderedAt", "serviceType", "stage", "status", "token"]);
    expect(toPublicShipmentSummary(order("inTransit", { trackingToken: undefined }), "x")).toBeUndefined();
  });
});

describe("link expiry", () => {
  it("keeps links for active shipments and for 30 days after the journey ends", () => {
    expect(isTrackingLinkExpired(order("inTransit"), [], NOW)).toBe(false);
    const recent = order("delivered", { deliveredAt: ago(60 * 24 * 10), updatedAt: ago(60 * 24 * 10) });
    expect(isTrackingLinkExpired(recent, [], NOW)).toBe(false);
    const old = order("delivered", { deliveredAt: ago(60 * 24 * 31), updatedAt: ago(60 * 24 * 31) });
    expect(isTrackingLinkExpired(old, [], NOW)).toBe(true);
  });
});

describe("relative time", () => {
  it("formats recent times and tolerates bad input", () => {
    expect(relativeTime(ago(0), NOW)).toBe("just now");
    expect(relativeTime(ago(12), NOW)).toBe("12 min ago");
    expect(relativeTime(ago(180), NOW)).toBe("3 hr ago");
    expect(relativeTime("nope", NOW)).toBeUndefined();
    expect(relativeTime(undefined, NOW)).toBeUndefined();
  });
});
