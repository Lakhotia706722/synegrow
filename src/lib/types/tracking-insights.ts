import { type OrderStatus } from "./order";

// ── ETA ──────────────────────────────────────────────────────────────────────

/** Which leg the remaining time covers. */
export type EtaStage = "awaiting_rider" | "to_pickup" | "to_dropoff";

/**
 * - `estimate`: an arrival time could be worked out.
 * - `completed`: delivered; `arrivalAt` is the actual delivery time if recorded.
 * - `not_applicable`: nothing is on its way (cancelled, returned, or a failed attempt awaiting a decision).
 * - `unavailable`: the order lacks the location data an estimate needs.
 */
export type EtaKind = "estimate" | "completed" | "not_applicable" | "unavailable";

/** Why an estimate is less certain, or why there is none. */
export type EtaReason =
  | "no_rider_location"
  | "invalid_rider_location"
  | "invalid_route"
  | "cancelled"
  | "returned"
  | "awaiting_reattempt"
  | "missing_delivered_at";

export interface EtaResult {
  kind: EtaKind;
  /** ISO time the package is expected at (or reached) the customer. */
  arrivalAt?: string;
  /** Whole minutes from `now`, never below 1 while an estimate is live. */
  minutesRemaining?: number;
  /** Straight-line distance still to cover, scaled by the road factor. */
  remainingKm?: number;
  stage?: EtaStage;
  /** high: live rider position; medium: rider assigned without a usable position; low: no rider yet. */
  confidence?: "high" | "medium" | "low";
  reason?: EtaReason;
  /** Always true in Release 1: the estimate comes from simulated movement, not real traffic. */
  simulated: true;
}

// ── SLA ──────────────────────────────────────────────────────────────────────

/**
 * Outcome against the delivery promise.
 * - Finished: `on_time` | `late`.
 * - In progress: `on_track` | `at_risk` | `breached` (deadline passed, not delivered).
 * - `not_applicable`: cancelled or returned; there is no delivery to judge.
 * - `unknown`: the data needed to judge it is missing (never counted as on time).
 */
export type SlaState = "on_time" | "late" | "on_track" | "at_risk" | "breached" | "not_applicable" | "unknown";

export type SlaReason =
  | "deadline_near"
  | "eta_after_deadline"
  | "failed_attempt"
  | "missing_delivered_at"
  | "missing_deadline"
  | "cancelled"
  | "returned";

/** Where the deadline came from: the order's own promise, or the service's standard time. */
export type SlaDeadlineSource = "promised" | "service_standard";

export type DelaySeverity = "minor" | "moderate" | "severe";

export interface SlaEvaluation {
  state: SlaState;
  status: OrderStatus;
  deadline?: string;
  deadlineSource?: SlaDeadlineSource;
  /** Actual delivery time (`deliveredAt`), when delivered and recorded. */
  completedAt?: string;
  /** Positive when past the deadline (delivered late, or breached). */
  minutesLate?: number;
  /** Minutes left before the deadline, for shipments still in progress. */
  minutesToDeadline?: number;
  /** Set for `late` and `breached`. */
  severity?: DelaySeverity;
  reason?: SlaReason;
}

// ── Timeline presentation ────────────────────────────────────────────────────

export type TimelineAudience = "public" | "merchant" | "admin" | "rider";

export type TimelineEntryState = "completed" | "current" | "upcoming" | "failed";

export type TimelineEntryKind =
  | "created"
  | "confirmed"
  | "assigned"
  | "pickedUp"
  | "inTransit"
  | "outForDelivery"
  | "reattempt"
  | "delivered"
  | "failed"
  | "cancelled"
  | "rto"
  /** Operations note for staff; never shown to customers or riders. */
  | "note";

export interface TimelineEntry {
  /** Event ID for recorded steps; `upcoming-<kind>` for steps still ahead. */
  id: string;
  kind: TimelineEntryKind;
  state: TimelineEntryState;
  title: string;
  /** Free-text description, only for non-public audiences. */
  description?: string;
  /** ISO time; missing when the event wasn't timestamped or the step is still ahead. */
  at?: string;
  /** Failure reason label, only for audiences allowed to see it. */
  reason?: string;
}
