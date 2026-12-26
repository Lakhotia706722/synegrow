export type NotificationType =
  | "order_created"
  | "order_assigned"
  | "order_picked_up"
  | "order_delivered"
  | "order_failed"
  | "order_out_for_delivery"
  | "order_rto"
  /** An offer ran out with no eligible rider left to ask. */
  | "order_unassigned"
  /** An admin escalated an order from the exception queue. */
  | "order_escalated"
  | "rider_assigned"
  | "payment_received"
  /** A customer used "Report a problem" on the public tracking page. */
  | "customer_report";

/** Who may see a notification. */
export type NotificationRecipient =
  | { role: "merchant"; merchantId: string }
  | { role: "rider"; riderId: string }
  | { role: "admin" };

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  entityId?: string;
  entityType?: "order" | "rider" | "merchant";
  readAt?: string;
  createdAt: string;
  /** Missing on notifications from before schema v3; the backfill derives it from the order. */
  recipients?: NotificationRecipient[];
  /** Customer reports only: what was reported, for staff and for duplicate detection. */
  report?: {
    reference: string;
    category: string;
    /** Plain text as the customer typed it (trimmed, control characters removed). Always rendered as text. */
    description?: string;
    /** Client-generated key; a retried submission with the same key returns the same report. */
    requestId: string;
  };
}
