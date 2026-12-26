import {
  type Notification,
  type NotificationRecipient,
  type NotificationType,
  type Order,
  type OrderStatus,
  type UserRole,
} from "@/lib/types";
import { newId } from "@/lib/mock/id";

export function createNotification(params: {
  type: NotificationType;
  title: string;
  body: string;
  entityId?: string;
  entityType?: "order" | "rider" | "merchant";
  recipients?: NotificationRecipient[];
}): Notification {
  return {
    // Random, not a counter: a counter restarts on reload and would overwrite stored notifications.
    id: newId("NTF"),
    type: params.type,
    title: params.title,
    body: params.body,
    entityId: params.entityId,
    entityType: params.entityType,
    recipients: params.recipients,
    createdAt: new Date().toISOString(),
  };
}

const STATUS_NOTIFICATION_MAP: Partial<
  Record<
    OrderStatus,
    {
      type: NotificationType;
      title: (awb: string) => string;
      body: (awb: string) => string;
      /** Operational problems also go to the platform admins. */
      alsoAdmin?: true;
    }
  >
> = {
  confirmed: {
    type: "order_created",
    title: (awb) => `Order ${awb} confirmed`,
    body: (awb) => `Your order ${awb} has been confirmed and is being processed.`,
  },
  assigned: {
    type: "order_assigned",
    title: (awb) => `Rider assigned for ${awb}`,
    body: (awb) => `A rider has been assigned to pick up order ${awb}.`,
  },
  pickedUp: {
    type: "order_picked_up",
    title: (awb) => `Order ${awb} picked up`,
    body: (awb) => `Your order ${awb} has been picked up and is on its way.`,
  },
  delivered: {
    type: "order_delivered",
    title: (awb) => `Order ${awb} delivered`,
    body: (awb) => `Your order ${awb} has been delivered successfully.`,
  },
  outForDelivery: {
    type: "order_out_for_delivery",
    title: (awb) => `Order ${awb} out for delivery`,
    body: (awb) => `Order ${awb} is with the rider and on its way to the customer.`,
  },
  failed: {
    type: "order_failed",
    title: (awb) => `Delivery failed for ${awb}`,
    body: (awb) => `Delivery attempt for order ${awb} was unsuccessful.`,
    alsoAdmin: true,
  },
  rto: {
    type: "order_rto",
    title: (awb) => `Order ${awb} returning to origin`,
    body: (awb) => `Order ${awb} could not be delivered and is being returned to the pickup address.`,
    alsoAdmin: true,
  },
};

/** Status-change notification for the order's merchant (and admins for failures and returns), or null when the status has none. */
export function onOrderStatusChange(
  order: Order,
  _oldStatus: OrderStatus,
  newStatus: OrderStatus,
): Notification | null {
  const mapping = STATUS_NOTIFICATION_MAP[newStatus];
  if (!mapping) return null;

  return createNotification({
    type: mapping.type,
    title: mapping.title(order.awb),
    body: mapping.body(order.awb),
    entityId: order.id,
    entityType: "order",
    recipients: [
      { role: "merchant", merchantId: order.merchantId },
      ...(mapping.alsoAdmin ? [{ role: "admin" as const }] : []),
    ],
  });
}

/** Notification identity of a signed-in user. */
export interface NotificationViewer {
  role: UserRole;
  merchantId?: string;
  riderId?: string;
}

/** Whether a notification is addressed to the viewer. Notifications without recipients are visible to nobody. */
export function isVisibleTo(notification: Notification, viewer: NotificationViewer): boolean {
  return (notification.recipients ?? []).some((r) => {
    if (r.role === "admin") return viewer.role === "admin";
    if (r.role === "merchant") return viewer.role === "merchant" && viewer.merchantId === r.merchantId;
    return viewer.role === "rider" && viewer.riderId === r.riderId;
  });
}

export function getNotifications(
  all: Notification[],
  options?: { unreadOnly?: boolean; limit?: number; offset?: number },
): Notification[] {
  let result = [...all].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );

  if (options?.unreadOnly) {
    result = result.filter((n) => !n.readAt);
  }

  const offset = options?.offset ?? 0;
  const limit = options?.limit ?? 50;
  return result.slice(offset, offset + limit);
}

export function markAsRead(notification: Notification): Notification {
  return { ...notification, readAt: new Date().toISOString() };
}
