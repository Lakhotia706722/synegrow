import { type EtaResult, type GeoPoint, type Order, type OrderStatus, type VehicleType } from "@/lib/types";
import { calculateDistance } from "@/features/orders/serviceability";
import { isUsableLocation } from "@/lib/validations/map";
import { deadlineOf } from "./sla";

/**
 * Simulated arrival estimates. Release 1 has no traffic data: an estimate is
 * the remaining straight-line distance, stretched by a road factor, at a fixed
 * city speed for the vehicle, plus handover time. Every result carries
 * `simulated: true` so screens can say so; none of this is a real-world prediction.
 *
 * Pure and deterministic: `now` is passed in.
 */

export interface EtaModel {
  /** Road distance ÷ straight-line distance in a city. */
  roadFactor: number;
  /** Average city speed in km/h. */
  speedKmh: Record<VehicleType, number>;
  /** Minutes to hand a package over at pickup and at drop-off. */
  handoverMinutes: number;
  /** Assumed minutes to find and assign a rider. */
  assignmentMinutes: number;
  /** Assumed approach distance (km) for a rider who isn't assigned or located yet. */
  approachKm: number;
}

export const DEFAULT_ETA_MODEL: EtaModel = {
  roadFactor: 1.3,
  speedKmh: { bike: 22, scooter: 20, van: 16 },
  handoverMinutes: 3,
  assignmentMinutes: 5,
  approachKm: 2,
};

export interface EtaInput {
  order: Pick<
    Order,
    "status" | "serviceType" | "pickupAddress" | "deliveryAddress" | "deliveredAt" | "createdAt" | "promisedBy" | "riderId"
  >;
  /** Latest known rider position, if any. */
  riderLocation?: Partial<GeoPoint> | null;
  vehicleType?: VehicleType;
  now: Date;
  model?: EtaModel;
}

/** Scheduled services are batched: before pickup, the promise is the honest estimate. */
const SCHEDULED = new Set(["sameDay", "nextDay"]);
const TO_DROPOFF = new Set<OrderStatus>(["pickedUp", "inTransit", "outForDelivery"]);

function roadKm(a: GeoPoint, b: GeoPoint, model: EtaModel): number {
  return calculateDistance(a.lat, a.lng, b.lat, b.lng) * model.roadFactor;
}

function point(address: { lat: number; lng: number }): Partial<GeoPoint> {
  return { lat: address.lat, lng: address.lng };
}

function estimate(
  now: Date,
  travelKm: number,
  extraMinutes: number,
  speedKmh: number,
  rest: Omit<EtaResult, "kind" | "arrivalAt" | "minutesRemaining" | "remainingKm" | "simulated">,
): EtaResult {
  const minutes = (travelKm / speedKmh) * 60 + extraMinutes;
  const minutesRemaining = Math.max(1, Math.ceil(minutes));
  return {
    kind: "estimate",
    arrivalAt: new Date(now.getTime() + minutesRemaining * 60_000).toISOString(),
    minutesRemaining,
    remainingKm: Math.round(travelKm * 10) / 10,
    simulated: true,
    ...rest,
  };
}

export function estimateArrival(input: EtaInput): EtaResult {
  const { order, now } = input;
  const model = input.model ?? DEFAULT_ETA_MODEL;

  switch (order.status) {
    case "delivered": {
      const t = order.deliveredAt ? new Date(order.deliveredAt) : undefined;
      return t && Number.isFinite(t.getTime())
        ? { kind: "completed", arrivalAt: t.toISOString(), simulated: true }
        : { kind: "completed", reason: "missing_delivered_at", simulated: true };
    }
    case "cancelled":
      return { kind: "not_applicable", reason: "cancelled", simulated: true };
    case "rto":
      return { kind: "not_applicable", reason: "returned", simulated: true };
    case "failed":
      // Nothing is moving until the merchant or an admin decides on a reattempt.
      return { kind: "not_applicable", reason: "awaiting_reattempt", simulated: true };
  }

  const pickup = point(order.pickupAddress);
  const dropoff = point(order.deliveryAddress);
  if (!isUsableLocation(pickup) || !isUsableLocation(dropoff)) {
    return { kind: "unavailable", reason: "invalid_route", simulated: true };
  }

  const speed = model.speedKmh[input.vehicleType ?? "bike"];
  const route = roadKm(pickup, dropoff, model);
  const rider = input.riderLocation;
  const located = isUsableLocation(rider);
  const locationReason = rider == null ? "no_rider_location" : "invalid_rider_location";

  if (order.status === "created" || order.status === "confirmed" || !order.riderId) {
    const deadline = deadlineOf(order);
    if (SCHEDULED.has(order.serviceType) && deadline && deadline.at > now.getTime()) {
      const minutesRemaining = Math.max(1, Math.ceil((deadline.at - now.getTime()) / 60_000));
      return {
        kind: "estimate",
        arrivalAt: new Date(deadline.at).toISOString(),
        minutesRemaining,
        remainingKm: Math.round(route * 10) / 10,
        stage: "awaiting_rider",
        confidence: "low",
        simulated: true,
      };
    }
    return estimate(now, model.approachKm * model.roadFactor + route, model.assignmentMinutes + 2 * model.handoverMinutes, speed, {
      stage: "awaiting_rider",
      confidence: "low",
    });
  }

  if (order.status === "assigned") {
    const approach = located ? roadKm(rider, pickup, model) : model.approachKm * model.roadFactor;
    return estimate(now, approach + route, 2 * model.handoverMinutes, speed, {
      stage: "to_pickup",
      confidence: located ? "high" : "medium",
      ...(located ? {} : { reason: locationReason }),
    });
  }

  if (TO_DROPOFF.has(order.status)) {
    // Without a position, assume the whole pickup→drop-off leg is still ahead.
    const remaining = located ? roadKm(rider, dropoff, model) : route;
    return estimate(now, remaining, model.handoverMinutes, speed, {
      stage: "to_dropoff",
      confidence: located ? "high" : "medium",
      ...(located ? {} : { reason: locationReason }),
    });
  }

  return { kind: "unavailable", reason: "invalid_route", simulated: true };
}

// ── Recalculation policy ─────────────────────────────────────────────────────

export interface EtaSnapshot {
  status: OrderStatus;
  location?: Partial<GeoPoint> | null;
  at: Date;
}

/** Rider movement under this many metres is GPS noise, not progress. */
export const MEANINGFUL_MOVE_METRES = 50;
/** Recalculate at least this often so the countdown stays honest while stopped. */
export const MAX_RECALC_INTERVAL_MS = 60_000;

/** Whether a new reading should trigger a recalculation. */
export function isMeaningfulUpdate(previous: EtaSnapshot | undefined, next: EtaSnapshot): boolean {
  if (!previous) return true;
  if (previous.status !== next.status) return true;
  if (next.at.getTime() - previous.at.getTime() >= MAX_RECALC_INTERVAL_MS) return true;
  const a = previous.location;
  const b = next.location;
  const aOk = isUsableLocation(a);
  const bOk = isUsableLocation(b);
  if (aOk !== bOk) return true;
  if (!aOk || !bOk) return false;
  return calculateDistance(a.lat, a.lng, b.lat, b.lng) * 1000 >= MEANINGFUL_MOVE_METRES;
}

/** Arrival changes smaller than this are absorbed, so the estimate doesn't flicker. */
export const ETA_HYSTERESIS_MINUTES = 2;

/**
 * Keeps the previous arrival time when a new estimate for the same stage differs
 * by less than the hysteresis, re-deriving minutes remaining from `now`. A stage
 * change, a different kind, or a big shift always takes the new estimate.
 */
export function smoothEta(previous: EtaResult | undefined, next: EtaResult, now: Date): EtaResult {
  if (!previous || previous.kind !== "estimate" || next.kind !== "estimate") return next;
  if (previous.stage !== next.stage || !previous.arrivalAt || !next.arrivalAt) return next;
  const prevAt = new Date(previous.arrivalAt).getTime();
  const nextAt = new Date(next.arrivalAt).getTime();
  if (Math.abs(nextAt - prevAt) >= ETA_HYSTERESIS_MINUTES * 60_000) return next;
  if (prevAt <= now.getTime()) return next;
  return {
    ...next,
    arrivalAt: previous.arrivalAt,
    minutesRemaining: Math.max(1, Math.ceil((prevAt - now.getTime()) / 60_000)),
  };
}
