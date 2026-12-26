import { type OrderStatus, type FailureReason } from "./order";
import { type GeoPoint } from "./address";

export interface TrackingEvent {
  id: string;
  orderId: string;
  status: OrderStatus;
  location?: GeoPoint;
  timestamp: string;
  description: string;
  actor?: string;
  /** Set on failed-attempt events. */
  reason?: FailureReason;
  /** Internal events are hidden from public tracking. Missing means public. */
  visibility?: "public" | "internal";
  /**
   * "note": an operations note (offer sent, reassigned, acknowledged, escalated)
   * that records something without changing the status. Always internal.
   * Missing means a status change.
   */
  kind?: "note";
}
