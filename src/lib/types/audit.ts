import { type UserRole } from "./user";

export type AuditAction =
  | "order.assign"
  | "order.cancel"
  | "order.reattempt"
  | "order.reattempt_override"
  | "order.rto"
  | "order.confirm"
  | "order.offer"
  | "order.reassign"
  | "order.acknowledge"
  | "order.escalate"
  | "offer.accept"
  | "offer.decline"
  | "offer.expire"
  | "rider.availability";

/**
 * Append-only record of an administrative action, or of a rider answering a job
 * offer (accept / decline) and the system expiring one. Never holds OTPs or
 * customer contact details.
 */
export interface AuditEntry {
  id: string;
  at: string;
  actorUserId: string;
  /** "system" for automatic actions such as an offer timing out. */
  actorRole: UserRole | "system";
  action: AuditAction;
  entityType: "order" | "rider";
  entityId: string;
  /** Short human-readable summary, e.g. "failed → outForDelivery". */
  summary: string;
  /** Required for overrides. */
  reason?: string;
}
