import { describe, it, expect } from "vitest";
import {
  DEFAULT_ETA_MODEL,
  estimateArrival,
  isMeaningfulUpdate,
  smoothEta,
  type EtaInput,
} from "@/features/tracking";
import { calculateDistance } from "@/features/orders/serviceability";
import { type Order } from "@/lib/types";
import { addMinutes, makeOrder } from "../fixtures/analytics-orders";

const NOW = new Date("2026-12-01T10:00:00.000Z");
const PICKUP = { lat: 19.119, lng: 72.847 };
const DROP = { lat: 19.136, lng: 72.828 };

function order(overrides: Partial<Order> = {}): EtaInput["order"] {
  const base = makeOrder({ createdAt: NOW.toISOString(), status: "assigned", riderId: "RDR-1" });
  return {
    ...base,
    pickupAddress: { ...base.pickupAddress, ...PICKUP },
    deliveryAddress: { ...base.deliveryAddress, ...DROP },
    deliveredAt: undefined,
    promisedBy: addMinutes(NOW.toISOString(), 60),
    ...overrides,
  };
}

const roadKm = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  calculateDistance(a.lat, a.lng, b.lat, b.lng) * DEFAULT_ETA_MODEL.roadFactor;

describe("estimateArrival with a live rider position", () => {
  it("to drop-off: remaining distance at the vehicle's speed plus handover", () => {
    const rider = { lat: 19.125, lng: 72.84 };
    const r = estimateArrival({ order: order({ status: "outForDelivery" }), riderLocation: rider, vehicleType: "bike", now: NOW });
    const km = roadKm(rider, DROP);
    const expected = Math.ceil((km / 22) * 60 + DEFAULT_ETA_MODEL.handoverMinutes);
    expect(r).toMatchObject({ kind: "estimate", stage: "to_dropoff", confidence: "high", minutesRemaining: expected, simulated: true });
    expect(r.remainingKm).toBeCloseTo(km, 1);
    expect(r.arrivalAt).toBe(new Date(NOW.getTime() + expected * 60_000).toISOString());
    expect(r.reason).toBeUndefined();
  });

  it("to pickup: covers rider → pickup → drop-off and both handovers", () => {
    const rider = { lat: 19.1, lng: 72.86 };
    const r = estimateArrival({ order: order({ status: "assigned" }), riderLocation: rider, vehicleType: "bike", now: NOW });
    const km = roadKm(rider, PICKUP) + roadKm(PICKUP, DROP);
    expect(r).toMatchObject({ stage: "to_pickup", confidence: "high" });
    expect(r.minutesRemaining).toBe(Math.ceil((km / 22) * 60 + 2 * DEFAULT_ETA_MODEL.handoverMinutes));
  });

  it("a slower vehicle takes longer for the same distance", () => {
    const input = { order: order({ status: "inTransit" }), riderLocation: { lat: 19.12, lng: 72.845 }, now: NOW };
    const bike = estimateArrival({ ...input, vehicleType: "bike" }).minutesRemaining ?? 0;
    const van = estimateArrival({ ...input, vehicleType: "van" }).minutesRemaining ?? 0;
    expect(van).toBeGreaterThan(bike);
  });

  it("never counts down below 1 minute while the delivery is open", () => {
    const r = estimateArrival({ order: order({ status: "outForDelivery" }), riderLocation: DROP, now: NOW, model: { ...DEFAULT_ETA_MODEL, handoverMinutes: 0 } });
    expect(r.minutesRemaining).toBe(1);
  });

  it("is deterministic", () => {
    const input = { order: order({ status: "inTransit" }), riderLocation: { lat: 19.12, lng: 72.84 }, now: NOW };
    expect(estimateArrival(input)).toEqual(estimateArrival(input));
  });
});

describe("estimateArrival with missing or invalid location data", () => {
  it("no rider position: assumes the whole pickup → drop-off leg, medium confidence", () => {
    const r = estimateArrival({ order: order({ status: "inTransit" }), now: NOW });
    expect(r).toMatchObject({ kind: "estimate", stage: "to_dropoff", confidence: "medium", reason: "no_rider_location" });
    expect(r.remainingKm).toBeCloseTo(roadKm(PICKUP, DROP), 1);
  });

  it("invalid rider coordinates are flagged and not used", () => {
    for (const bad of [{ lat: 200, lng: 72 }, { lat: Number.NaN, lng: 72 }, { lat: 0, lng: 0 }, { lat: 19 }]) {
      const r = estimateArrival({ order: order({ status: "outForDelivery" }), riderLocation: bad, now: NOW });
      expect(r).toMatchObject({ kind: "estimate", confidence: "medium", reason: "invalid_rider_location" });
    }
  });

  it("unavailable when the pickup or drop-off has no usable coordinates", () => {
    const o = order({ status: "inTransit" });
    const r = estimateArrival({ order: { ...o, deliveryAddress: { ...o.deliveryAddress, lat: 0, lng: 0 } }, now: NOW });
    expect(r).toEqual({ kind: "unavailable", reason: "invalid_route", simulated: true });
  });
});

describe("estimateArrival before a rider is assigned", () => {
  it("instant/on-demand: travel estimate including assignment time, low confidence", () => {
    const r = estimateArrival({ order: order({ status: "confirmed", riderId: undefined }), now: NOW });
    expect(r).toMatchObject({ kind: "estimate", stage: "awaiting_rider", confidence: "low" });
    expect(r.minutesRemaining).toBeGreaterThan(DEFAULT_ETA_MODEL.assignmentMinutes);
  });

  it("scheduled services estimate the promised time, not a 20-minute countdown", () => {
    const promisedBy = addMinutes(NOW.toISOString(), 1440);
    const r = estimateArrival({ order: order({ status: "confirmed", riderId: undefined, serviceType: "nextDay", promisedBy }), now: NOW });
    expect(r).toMatchObject({ stage: "awaiting_rider", arrivalAt: promisedBy, minutesRemaining: 1440 });
  });
});

describe("estimateArrival for finished or paused shipments", () => {
  it("completed: reports the actual delivery time", () => {
    const deliveredAt = addMinutes(NOW.toISOString(), 42);
    expect(estimateArrival({ order: order({ status: "delivered", deliveredAt }), now: NOW })).toEqual({
      kind: "completed",
      arrivalAt: deliveredAt,
      simulated: true,
    });
  });

  it("completed without a recorded time says so instead of inventing one", () => {
    expect(estimateArrival({ order: order({ status: "delivered" }), now: NOW })).toMatchObject({
      kind: "completed",
      reason: "missing_delivered_at",
    });
  });

  it("cancelled, returned and failed-awaiting-decision have no estimate", () => {
    expect(estimateArrival({ order: order({ status: "cancelled" }), now: NOW })).toMatchObject({ kind: "not_applicable", reason: "cancelled" });
    expect(estimateArrival({ order: order({ status: "rto" }), now: NOW })).toMatchObject({ kind: "not_applicable", reason: "returned" });
    expect(estimateArrival({ order: order({ status: "failed" }), now: NOW })).toMatchObject({ kind: "not_applicable", reason: "awaiting_reattempt" });
  });
});

describe("recalculation", () => {
  const snap = (lat: number, ms = 0, status: Order["status"] = "inTransit") => ({
    status,
    location: { lat, lng: 72.84 },
    at: new Date(NOW.getTime() + ms),
  });

  it("recalculates on the first reading, a status change, real movement, or after a minute", () => {
    expect(isMeaningfulUpdate(undefined, snap(19.12))).toBe(true);
    expect(isMeaningfulUpdate(snap(19.12), snap(19.12, 1000, "outForDelivery"))).toBe(true);
    expect(isMeaningfulUpdate(snap(19.12), snap(19.1210, 1000))).toBe(true); // ~111 m
    expect(isMeaningfulUpdate(snap(19.12), snap(19.12, 60_000))).toBe(true);
  });

  it("ignores jitter under 50 m", () => {
    expect(isMeaningfulUpdate(snap(19.12), snap(19.1202, 5000))).toBe(false); // ~22 m
  });

  it("a position appearing or disappearing is meaningful", () => {
    expect(isMeaningfulUpdate({ ...snap(19.12), location: undefined }, snap(19.12, 1000))).toBe(true);
  });

  it("smoothing keeps the previous arrival for small changes in the same stage", () => {
    const prev = estimateArrival({ order: order({ status: "inTransit" }), riderLocation: { lat: 19.125, lng: 72.84 }, now: NOW });
    const later = new Date(NOW.getTime() + 30_000);
    const next = { ...prev, arrivalAt: new Date(new Date(prev.arrivalAt!).getTime() + 60_000).toISOString() };
    const smoothed = smoothEta(prev, next, later);
    expect(smoothed.arrivalAt).toBe(prev.arrivalAt);
    expect(smoothed.minutesRemaining).toBe(Math.ceil((new Date(prev.arrivalAt!).getTime() - later.getTime()) / 60_000));
  });

  it("smoothing takes big shifts and stage changes as they are", () => {
    const prev = estimateArrival({ order: order({ status: "inTransit" }), riderLocation: { lat: 19.125, lng: 72.84 }, now: NOW });
    const big = { ...prev, arrivalAt: new Date(new Date(prev.arrivalAt!).getTime() + 10 * 60_000).toISOString() };
    expect(smoothEta(prev, big, NOW)).toBe(big);
    const otherStage = { ...prev, stage: "to_pickup" as const };
    expect(smoothEta(prev, otherStage, NOW)).toBe(otherStage);
    const done = { kind: "completed" as const, simulated: true as const };
    expect(smoothEta(prev, done, NOW)).toBe(done);
  });
});
