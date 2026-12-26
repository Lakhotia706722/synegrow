import { type AuditEntry, type Notification, type Order, type Rider, type TrackingEvent } from "@/lib/types";
import { closedOffer, eligibleRiders, isOfferLive, makeOffer } from "@/features/riders/dispatch";
import { createNotification } from "@/features/notifications/service";
import { createAuditEntry } from "@/features/admin/audit";
import { newId } from "@/lib/mock/id";

export interface OfferExpiryResult {
  order: Order;
  notifications: Notification[];
  audit: AuditEntry[];
  events: TrackingEvent[];
  /** Rider the job moved to, or undefined when nobody was left to ask. */
  nextRiderId?: string;
}

/**
 * True when the order holds an offer that ran out and hasn't been handled yet.
 * A handled offer either names a new rider, or (when nobody was left) lists
 * its rider in `passedBy`.
 */
export function hasUnhandledExpiredOffer(order: Order, now: number): boolean {
  const offer = order.offer;
  return (
    order.status === "confirmed" &&
    !!offer &&
    !!offer.riderId &&
    !offer.passedBy.includes(offer.riderId) &&
    !isOfferLive(offer, now)
  );
}

/** Earliest moment one of these orders' offers runs out, for scheduling the next sweep. */
export function nextOfferExpiry(orders: Order[], now: number): number | undefined {
  let next: number | undefined;
  for (const o of orders) {
    if (o.status !== "confirmed" || !o.offer?.riderId || o.offer.passedBy.includes(o.offer.riderId)) continue;
    const at = new Date(o.offer.expiresAt).getTime();
    if (!Number.isFinite(at)) continue;
    const due = Math.max(at, now);
    if (next === undefined || due < next) next = due;
  }
  return next;
}

/**
 * Handles an offer that timed out: the rider counts as having passed, and the
 * job goes to the next eligible rider. When nobody is left, the offer is
 * closed and the merchant and admins are told. Returns null when there is
 * nothing to do (already handled, accepted, or still live). Pure; run it inside
 * the same transaction that reads the order so two tabs can't both handle it.
 */
export function expireOffer(order: Order, riders: Rider[], orders: Order[], now: Date): OfferExpiryResult | null {
  const nowMs = now.getTime();
  if (!hasUnhandledExpiredOffer(order, nowMs)) return null;
  const expiredRider = order.offer!.riderId;
  const nowIso = now.toISOString();

  const probe: Order = { ...order, offer: { ...order.offer!, passedBy: [...order.offer!.passedBy, expiredRider] } };
  const next = eligibleRiders(probe, riders, orders, nowMs)[0];
  const notifications: Notification[] = [];

  let updated: Order;
  let description: string;
  if (next) {
    updated = { ...order, offer: makeOffer(order, next.id, nowMs, [expiredRider]) };
    description = `Offer to rider ${expiredRider} expired; offered to ${next.id}`;
    notifications.push(
      createNotification({
        type: "rider_assigned",
        title: `New delivery offer ${order.awb}`,
        body: "Accept within 30 seconds to take this job.",
        entityId: order.id,
        entityType: "order",
        recipients: [{ role: "rider", riderId: next.id }],
      }),
    );
  } else {
    updated = { ...order, offer: closedOffer(order, nowMs, [expiredRider]) };
    description = `Offer to rider ${expiredRider} expired; no other rider available`;
    notifications.push(
      createNotification({
        type: "order_unassigned",
        title: `No rider accepted ${order.awb}`,
        body: "Every nearby available rider passed on this job. Try finding a rider again shortly.",
        entityId: order.id,
        entityType: "order",
        recipients: [{ role: "merchant", merchantId: order.merchantId }, { role: "admin" }],
      }),
    );
  }

  const eventId = newId("TRK");
  const event: TrackingEvent = {
    id: eventId,
    orderId: order.id,
    status: order.status,
    timestamp: nowIso,
    description,
    actor: "system",
    visibility: "internal",
    kind: "note",
  };

  const audit = createAuditEntry({
    actorUserId: "system",
    actorRole: "system",
    action: "offer.expire",
    entityType: "order",
    entityId: order.id,
    summary: next ? `${expiredRider} timed out → offered to ${next.id}` : `${expiredRider} timed out → no rider left`,
    at: now,
  });

  return {
    order: {
      ...updated,
      timeline: [...updated.timeline, eventId],
      version: (order.version ?? 1) + 1,
      updatedAt: nowIso,
    },
    notifications,
    audit: [audit],
    events: [event],
    nextRiderId: next?.id,
  };
}
