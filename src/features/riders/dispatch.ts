import { type Order, type Rider, type RiderOffer, OFFER_TTL_MS, ACTIVE_RIDER_STATUSES } from "@/lib/types";
import { calculateDistance } from "@/features/orders/serviceability";
import { HUBS, getHubForPincode } from "@/lib/mock/seed/geography";

function cityOfHub(hubId: string): string | undefined {
  return HUBS.find((h) => h.id === hubId)?.city;
}

/** True while the offer can still be accepted. Not a type guard: an expired offer is still an offer. */
export function isOfferLive(offer: RiderOffer | undefined, now: number): boolean {
  return !!offer && new Date(offer.expiresAt).getTime() > now;
}

/**
 * Riders who may be offered this order, best first: available, in the pickup
 * city, not already passed on this order, not holding another live offer.
 * Riders at the pickup hub come before the rest of the city; ties go to the nearest.
 */
export function eligibleRiders(order: Order, riders: Rider[], allOrders: Order[], now: number): Rider[] {
  const pickupHub = getHubForPincode(order.pickupAddress.pinCode);
  const city = pickupHub?.city ?? order.pickupAddress.city;
  const passed = new Set(order.offer?.passedBy ?? []);
  const holdingOffer = new Set(
    allOrders
      .filter((o) => o.id !== order.id && o.status === "confirmed" && isOfferLive(o.offer, now))
      .map((o) => o.offer!.riderId),
  );

  const distance = (r: Rider) =>
    calculateDistance(
      order.pickupAddress.lat, order.pickupAddress.lng,
      r.currentLocation.lat, r.currentLocation.lng,
    );

  return riders
    .filter(
      (r) =>
        r.status === "available" &&
        cityOfHub(r.hubId) === city &&
        !passed.has(r.id) &&
        !holdingOffer.has(r.id),
    )
    .sort((a, b) => {
      const hubRank = Number(b.hubId === pickupHub?.id) - Number(a.hubId === pickupHub?.id);
      return hubRank !== 0 ? hubRank : distance(a) - distance(b);
    });
}

/** New offer to `riderId`, carrying over the riders who already passed. */
export function makeOffer(order: Order, riderId: string, now: number, extraPassed: string[] = []): RiderOffer {
  const passedBy = Array.from(new Set([...(order.offer?.passedBy ?? []), ...extraPassed]));
  return {
    riderId,
    offeredAt: new Date(now).toISOString(),
    expiresAt: new Date(now + OFFER_TTL_MS).toISOString(),
    passedBy,
  };
}

/** Offer with no live recipient, kept so `passedBy` survives when nobody is left to ask. */
export function closedOffer(order: Order, now: number, extraPassed: string[] = []): RiderOffer {
  const passedBy = Array.from(new Set([...(order.offer?.passedBy ?? []), ...extraPassed]));
  const at = new Date(now).toISOString();
  return { riderId: order.offer?.riderId ?? "", offeredAt: order.offer?.offeredAt ?? at, expiresAt: at, passedBy };
}

/** Number of jobs the rider is currently carrying, ignoring `exceptOrderId`. */
export function activeJobCount(riderId: string, allOrders: Order[], exceptOrderId?: string): number {
  return allOrders.filter(
    (o) => o.id !== exceptOrderId && o.riderId === riderId && ACTIVE_RIDER_STATUSES.includes(o.status),
  ).length;
}

/** Rider after finishing (or dropping) one job: busy while other jobs remain, otherwise available. */
export function releaseFromJob(rider: Rider, remainingActive: number, delivered: boolean): Rider {
  return {
    ...rider,
    status: rider.status === "offline" ? "offline" : remainingActive > 0 ? "busy" : "available",
    deliveriesToday: rider.deliveriesToday + (delivered ? 1 : 0),
  };
}
