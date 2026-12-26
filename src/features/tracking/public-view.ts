import {
  type GeoPoint,
  type Order,
  type PublicNotice,
  type PublicShipmentSummary,
  type PublicStage,
  type PublicTrackingView,
  type Rider,
  type TrackingEvent,
  MAX_DELIVERY_ATTEMPTS,
} from "@/lib/types";
import { calculateDistance } from "@/features/orders/serviceability";
import { isUsableLocation } from "@/lib/validations/map";
import { getHubForPincode } from "@/lib/mock/seed/geography";
import { estimateArrival } from "./eta";
import { evaluateSla, needsAttention } from "./sla";
import { buildTimeline } from "./timeline";

/**
 * The public tracking whitelist. Everything a customer sees is assembled here,
 * field by field, from the order. Nothing is copied wholesale, so fields
 * added to Order later stay private unless someone adds them here on purpose.
 *
 * Pure: `now` is passed in.
 */

const MINUTE = 60_000;
/** A tracking link keeps working this long after the shipment's journey ends. */
export const TRACKING_LINK_TTL_DAYS = 30;
/** A rider position older than this is shown as possibly out of date… */
export const RIDER_LOCATION_STALE_MS = 5 * MINUTE;
/** …and older than this it isn't shown at all. */
export const RIDER_LOCATION_MAX_AGE_MS = 30 * MINUTE;

/** Statuses during which the customer sees the rider's first name and vehicle. */
const RIDER_VISIBLE = new Set<Order["status"]>(["assigned", "pickedUp", "inTransit", "outForDelivery"]);
const TERMINAL = new Set<Order["status"]>(["delivered", "cancelled", "rto"]);
const BEFORE_PICKUP = new Set<Order["status"]>(["created", "confirmed", "assigned"]);

function validTime(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : undefined;
}

/** Rounds a point to 2 decimals (about 1.1 km), so it shows an area, not a door. */
export function generalizePoint(point: GeoPoint): GeoPoint {
  return { lat: Math.round(point.lat * 100) / 100, lng: Math.round(point.lng * 100) / 100 };
}

/** "400069" → "4000XX". */
export function maskPinCode(pin: string): string {
  return pin.length > 2 ? `${pin.slice(0, -2)}XX` : "XX";
}

export function firstNameOf(fullName: string | undefined): string | undefined {
  const first = fullName?.trim().split(/\s+/)[0];
  if (!first || first.toLowerCase() === "not") return undefined; // "Not recorded" placeholder
  return first;
}

function failedAttempts(order: Order): number {
  return order.deliveryAttempts?.length ?? 0;
}

/** When the journey ended (delivered, returned or cancelled), or undefined while it is still open. */
export function journeyEndedAt(order: Order, events: readonly TrackingEvent[]): number | undefined {
  if (!TERMINAL.has(order.status)) return undefined;
  if (order.status === "delivered") {
    const delivered = validTime(order.deliveredAt);
    if (delivered !== undefined) return delivered;
  }
  const terminal = events
    .filter((e) => e.status === order.status)
    .map((e) => validTime(e.timestamp))
    .filter((t): t is number => t !== undefined);
  return terminal.length ? Math.max(...terminal) : validTime(order.updatedAt);
}

export function trackingLinkExpiresAt(order: Order, events: readonly TrackingEvent[]): number | undefined {
  const ended = journeyEndedAt(order, events);
  return ended === undefined ? undefined : ended + TRACKING_LINK_TTL_DAYS * 24 * 60 * MINUTE;
}

export function isTrackingLinkExpired(order: Order, events: readonly TrackingEvent[], now: Date): boolean {
  const expires = trackingLinkExpiresAt(order, events);
  return expires !== undefined && now.getTime() > expires;
}

export function publicStage(order: Order): PublicStage {
  switch (order.status) {
    case "created":
      return "placed";
    case "confirmed":
      return "confirmed";
    case "assigned":
      return "pickup_scheduled";
    case "pickedUp":
      return "picked_up";
    case "inTransit":
      return "in_transit";
    case "outForDelivery":
      return failedAttempts(order) > 0 ? "reattempt_out_for_delivery" : "out_for_delivery";
    case "failed":
      return "attempt_failed";
    case "delivered":
      return "delivered";
    case "rto":
      return "returned";
    case "cancelled":
      return "cancelled";
  }
}

export interface PublicViewContext {
  merchantName: string;
  /** The rider assigned to this order, if any. Other riders must never be passed. */
  rider?: Rider;
  now: Date;
}

export function toPublicTrackingView(order: Order, events: readonly TrackingEvent[], ctx: PublicViewContext): PublicTrackingView {
  const { now } = ctx;
  const nowMs = now.getTime();
  const rider = ctx.rider && ctx.rider.id === order.riderId ? ctx.rider : undefined;
  const attempts = failedAttempts(order);

  // Live rider position: only while out for delivery, and only a recent fix.
  const fixAt = validTime(rider?.locationUpdatedAt);
  const fixAge = fixAt === undefined ? undefined : nowMs - fixAt;
  const recent = fixAge !== undefined && fixAge >= -MINUTE && fixAge <= RIDER_LOCATION_MAX_AGE_MS;
  const liveFix =
    order.status === "outForDelivery" && rider && recent && isUsableLocation(rider.currentLocation) ? rider.currentLocation : undefined;

  // Before "out for delivery" the ETA ignores the rider's position: an arrival
  // time that moves with the rider would hint at where they are.
  const eta = estimateArrival({ order, riderLocation: liveFix, vehicleType: rider?.vehicleType, now });
  const sla = evaluateSla(order, now, { etaAt: eta.kind === "estimate" ? eta.arrivalAt : undefined });

  const notices: PublicNotice[] = [];
  if (order.status === "cancelled") notices.push("cancelled");
  if (order.status === "rto") notices.push("returned");
  if (order.status === "failed") {
    notices.push(attempts >= MAX_DELIVERY_ATTEMPTS ? "max_attempts_reached" : "attempt_failed");
  }
  if (order.status === "outForDelivery" && attempts > 0) notices.push("reattempt_scheduled");
  if (sla.state === "late") notices.push("delivered_late");
  if (needsAttention(sla) && order.status !== "failed") {
    notices.push(BEFORE_PICKUP.has(order.status) ? "pickup_delayed" : "delivery_delayed");
  }

  const pickup = { lat: order.pickupAddress.lat, lng: order.pickupAddress.lng };
  const dropoff = { lat: order.deliveryAddress.lat, lng: order.deliveryAddress.lng };
  const pickupOk = isUsableLocation(pickup);
  const dropoffOk = isUsableLocation(dropoff);
  let routeProgress: number | undefined;
  if (liveFix && pickupOk && dropoffOk) {
    const total = calculateDistance(pickup.lat, pickup.lng, dropoff.lat, dropoff.lng);
    const left = calculateDistance(liveFix.lat, liveFix.lng, dropoff.lat, dropoff.lng);
    routeProgress = total > 0 ? Math.round(Math.min(1, Math.max(0, 1 - left / total)) * 100) / 100 : undefined;
  }

  // Timeline: public audience, and event IDs replaced, since they are internal record IDs.
  const timeline = buildTimeline(order, events, { audience: "public" }).map((entry, i) => ({
    ...entry,
    id: entry.state === "upcoming" ? entry.id : `step-${i + 1}`,
  }));

  const lastUpdates = [validTime(order.updatedAt), order.status === "outForDelivery" && liveFix ? fixAt : undefined].filter(
    (t): t is number => t !== undefined,
  );
  const linkExpires = trackingLinkExpiresAt(order, events);
  const area = getHubForPincode(order.deliveryAddress.pinCode)?.name.replace(/\s*Hub$/, "");

  return {
    awb: order.awb,
    status: order.status,
    stage: publicStage(order),
    serviceType: order.serviceType,
    orderedAt: order.createdAt,
    ...(order.promisedBy ? { promisedBy: order.promisedBy } : {}),
    ...(order.status === "delivered" && order.deliveredAt ? { deliveredAt: order.deliveredAt } : {}),
    merchantName: ctx.merchantName,
    ...(firstNameOf(order.customer?.name) ? { recipientFirstName: firstNameOf(order.customer?.name) } : {}),
    destination: { ...(area ? { area } : {}), city: order.deliveryAddress.city, pinCode: maskPinCode(order.deliveryAddress.pinCode) },
    timeline,
    attempts: { failed: attempts, max: MAX_DELIVERY_ATTEMPTS },
    notices,
    ...(rider && RIDER_VISIBLE.has(order.status) && firstNameOf(rider.name)
      ? { rider: { firstName: firstNameOf(rider.name)!, vehicleType: rider.vehicleType } }
      : {}),
    map: {
      ...(pickupOk && BEFORE_PICKUP.has(order.status) ? { pickupArea: generalizePoint(pickup) } : {}),
      ...(dropoffOk && !TERMINAL.has(order.status) ? { destinationArea: generalizePoint(dropoff) } : {}),
      ...(liveFix && fixAt !== undefined
        ? { rider: { position: liveFix, updatedAt: new Date(fixAt).toISOString(), stale: (fixAge ?? 0) > RIDER_LOCATION_STALE_MS } }
        : {}),
      ...(routeProgress !== undefined ? { routeProgress } : {}),
      ...(order.status === "outForDelivery" && !liveFix ? { riderLocationUnavailable: true } : {}),
    },
    eta: {
      kind: eta.kind,
      ...(eta.arrivalAt ? { arrivalAt: eta.arrivalAt } : {}),
      ...(eta.stage ? { stage: eta.stage } : {}),
      ...(eta.confidence ? { confidence: eta.confidence } : {}),
      simulated: true,
    },
    sla: {
      state: sla.state,
      ...(sla.deadline ? { deadline: sla.deadline } : {}),
      ...(sla.minutesLate !== undefined ? { minutesLate: sla.minutesLate } : {}),
    },
    deliveryCodeAvailable: order.status === "outForDelivery" && Boolean(order.deliveryOtp),
    lastUpdatedAt: new Date(lastUpdates.length ? Math.max(...lastUpdates) : nowMs).toISOString(),
    ...(linkExpires !== undefined ? { linkExpiresAt: new Date(linkExpires).toISOString() } : {}),
  };
}

export function toPublicShipmentSummary(order: Order, merchantName: string): PublicShipmentSummary | undefined {
  if (!order.trackingToken) return undefined;
  return {
    token: order.trackingToken,
    awb: order.awb,
    merchantName,
    status: order.status,
    stage: publicStage(order),
    serviceType: order.serviceType,
    orderedAt: order.createdAt,
    city: order.deliveryAddress.city,
  };
}
