import {
  type DeliveryAttempt,
  type FailureReason,
  type Notification,
  type Order,
  type OrderCustomer,
  type TrackingEvent,
  SERVICE_CONFIGS,
} from "@/lib/types";
import { newOtp, newTrackingToken } from "@/lib/mock/id";

/** Secrets are injectable so the backfill can be tested deterministically. */
export interface OrderSecrets {
  trackingToken: () => string;
  otp: () => string;
}

export const SECURE_SECRETS: OrderSecrets = { trackingToken: newTrackingToken, otp: newOtp };

export function promisedByFor(order: Pick<Order, "createdAt" | "serviceType">): string {
  const minutes = SERVICE_CONFIGS[order.serviceType].estimatedMinutes;
  return new Date(new Date(order.createdAt).getTime() + minutes * 60_000).toISOString();
}

function reasonFromDescription(description: string): FailureReason {
  const d = description.toLowerCase();
  if (d.includes("unavailable")) return "customer_unavailable";
  if (d.includes("address")) return "address_issue";
  if (d.includes("refused")) return "customer_refused";
  return "other";
}

/**
 * Schema-v3 backfill for one order. Only fills fields that are missing; existing
 * values are never changed, so running it twice is a no-op. Tracking events are
 * used to recover pickup/delivery times and failed attempts.
 */
export function withOrderDefaults(
  order: Order,
  events: TrackingEvent[],
  customerFor: (order: Order) => OrderCustomer,
  secrets: OrderSecrets = SECURE_SECRETS,
): Order {
  const own = events
    .filter((e) => e.orderId === order.id)
    .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const firstAt = (status: Order["status"]) => own.find((e) => e.status === status)?.timestamp;

  const attempts: DeliveryAttempt[] = own
    .filter((e) => e.status === "failed")
    .map((e, i) => ({
      attempt: i + 1,
      at: e.timestamp,
      reason: e.reason ?? reasonFromDescription(e.description),
      riderId: order.riderId,
    }));

  return {
    ...order,
    customer: order.customer ?? customerFor(order),
    promisedBy: order.promisedBy ?? promisedByFor(order),
    pickedUpAt: order.pickedUpAt ?? firstAt("pickedUp"),
    deliveredAt:
      order.deliveredAt ?? (order.status === "delivered" ? firstAt("delivered") ?? order.updatedAt : undefined),
    deliveryAttempts: order.deliveryAttempts ?? attempts,
    trackingToken: order.trackingToken ?? secrets.trackingToken(),
    pickupOtp: order.pickupOtp ?? secrets.otp(),
    deliveryOtp: order.deliveryOtp ?? secrets.otp(),
    version: order.version ?? 1,
  };
}

/** True when the order predates schema v3 and needs `withOrderDefaults`. */
export function needsBackfill(order: Order): boolean {
  return order.version === undefined || order.trackingToken === undefined || order.customer === undefined;
}

/** Schema-v3 backfill for a notification: address it to the merchant of its order. */
export function withNotificationDefaults(
  notification: Notification,
  merchantOfOrder: (orderId: string) => string | undefined,
): Notification {
  if (notification.recipients) return notification;
  const merchantId =
    notification.entityType === "order" && notification.entityId ? merchantOfOrder(notification.entityId) : undefined;
  return { ...notification, recipients: merchantId ? [{ role: "merchant", merchantId }] : [{ role: "admin" }] };
}
