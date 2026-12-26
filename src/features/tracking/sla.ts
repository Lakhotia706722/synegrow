import {
  type DelaySeverity,
  type Order,
  type SlaDeadlineSource,
  type SlaEvaluation,
  SERVICE_CONFIGS,
} from "@/lib/types";

/**
 * Delivery-promise evaluation. This is the single definition of "delivered",
 * "on time" and "delivery duration" for the whole app: Phase 6 analytics
 * (`deliveryMinutes`, `isOnTime`) delegate here, so a merchant, an admin and
 * the analytics pages always agree about the same order.
 *
 * All functions are pure: `now` is passed in, nothing is read from the clock.
 */

export interface SlaThresholds {
  /** An open shipment is at risk when less than this share of its window is left… */
  atRiskShare: number;
  /** …or fewer than this many minutes, whichever is larger. */
  atRiskMinMinutes: number;
  /** Lateness up to this many minutes is "minor". */
  minorMaxMinutes: number;
  /** Lateness up to this many minutes is "moderate"; beyond it, "severe". */
  moderateMaxMinutes: number;
}

export const DEFAULT_SLA_THRESHOLDS: SlaThresholds = {
  atRiskShare: 0.25,
  atRiskMinMinutes: 10,
  minorMaxMinutes: 15,
  moderateMaxMinutes: 60,
};

const MINUTE = 60_000;

function validTime(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : undefined;
}

/**
 * The delivery deadline: the order's own promise, or, for records without one,
 * the creation time plus the service's standard minutes. Undefined only when
 * neither can be worked out (no valid creation time).
 */
export function deadlineOf(
  order: Pick<Order, "promisedBy" | "createdAt" | "serviceType">,
): { at: number; source: SlaDeadlineSource } | undefined {
  const promised = validTime(order.promisedBy);
  if (promised !== undefined) return { at: promised, source: "promised" };
  const created = validTime(order.createdAt);
  const config = SERVICE_CONFIGS[order.serviceType];
  if (created === undefined || !config) return undefined;
  return { at: created + config.estimatedMinutes * MINUTE, source: "service_standard" };
}

/**
 * When the order was actually delivered. Only `deliveredAt` counts: `updatedAt`
 * moves on any later write, so it is not a delivery time. Undefined if the order
 * is not delivered or the time was never recorded.
 */
export function deliveredAtOf(order: Pick<Order, "status" | "deliveredAt">): number | undefined {
  if (order.status !== "delivered") return undefined;
  return validTime(order.deliveredAt);
}

/** Minutes from creation to delivery, or undefined when it can't be measured. Never negative. */
export function deliveryDurationMinutes(
  order: Pick<Order, "status" | "deliveredAt" | "createdAt">,
): number | undefined {
  const delivered = deliveredAtOf(order);
  const created = validTime(order.createdAt);
  if (delivered === undefined || created === undefined) return undefined;
  return Math.max(0, Math.round((delivered - created) / MINUTE));
}

/**
 * Whether a delivered order met its deadline. Undefined when the order is not
 * delivered or the answer can't be known, so incomplete data is never counted
 * as a success.
 */
export function wasDeliveredOnTime(
  order: Pick<Order, "status" | "deliveredAt" | "createdAt" | "promisedBy" | "serviceType">,
): boolean | undefined {
  const delivered = deliveredAtOf(order);
  const deadline = deadlineOf(order);
  if (delivered === undefined || deadline === undefined) return undefined;
  return delivered <= deadline.at;
}

export function delaySeverity(minutesLate: number, thresholds: SlaThresholds = DEFAULT_SLA_THRESHOLDS): DelaySeverity {
  if (minutesLate <= thresholds.minorMaxMinutes) return "minor";
  if (minutesLate <= thresholds.moderateMaxMinutes) return "moderate";
  return "severe";
}

export interface SlaContext {
  /** Expected arrival from the ETA engine; an ETA past the deadline marks the shipment at risk. */
  etaAt?: string;
  thresholds?: SlaThresholds;
}

/**
 * Evaluates one order against its delivery promise at time `now`.
 *
 * - cancelled / rto → `not_applicable`
 * - delivered → `on_time` or `late` by `deliveredAt`; `unknown` if it was never recorded
 * - open → `breached` once the deadline passes; `at_risk` when the ETA is past
 *   the deadline, a delivery attempt failed, or little of the window is left;
 *   otherwise `on_track`
 */
export function evaluateSla(order: Order, now: Date, context: SlaContext = {}): SlaEvaluation {
  const thresholds = context.thresholds ?? DEFAULT_SLA_THRESHOLDS;
  const base = { status: order.status };

  if (order.status === "cancelled") return { ...base, state: "not_applicable", reason: "cancelled" };
  if (order.status === "rto") return { ...base, state: "not_applicable", reason: "returned" };

  const deadline = deadlineOf(order);
  if (!deadline) return { ...base, state: "unknown", reason: "missing_deadline" };
  const withDeadline = { ...base, deadline: new Date(deadline.at).toISOString(), deadlineSource: deadline.source };

  if (order.status === "delivered") {
    const delivered = deliveredAtOf(order);
    if (delivered === undefined) return { ...withDeadline, state: "unknown", reason: "missing_delivered_at" };
    const completedAt = new Date(delivered).toISOString();
    const minutesLate = Math.ceil((delivered - deadline.at) / MINUTE);
    if (minutesLate <= 0) return { ...withDeadline, state: "on_time", completedAt };
    return { ...withDeadline, state: "late", completedAt, minutesLate, severity: delaySeverity(minutesLate, thresholds) };
  }

  const nowMs = now.getTime();
  if (nowMs > deadline.at) {
    const minutesLate = Math.ceil((nowMs - deadline.at) / MINUTE);
    return { ...withDeadline, state: "breached", minutesLate, severity: delaySeverity(minutesLate, thresholds) };
  }

  const minutesToDeadline = Math.floor((deadline.at - nowMs) / MINUTE);
  const open = { ...withDeadline, minutesToDeadline };

  const eta = validTime(context.etaAt);
  if (eta !== undefined && eta > deadline.at) return { ...open, state: "at_risk", reason: "eta_after_deadline" };
  if (order.status === "failed") return { ...open, state: "at_risk", reason: "failed_attempt" };

  const created = validTime(order.createdAt);
  const windowMinutes = created !== undefined ? Math.max(0, (deadline.at - created) / MINUTE) : 0;
  const buffer = Math.max(thresholds.atRiskMinMinutes, windowMinutes * thresholds.atRiskShare);
  if (minutesToDeadline < buffer) return { ...open, state: "at_risk", reason: "deadline_near" };

  return { ...open, state: "on_track" };
}

/** States that need operational attention, for exception queues and badges. */
export function needsAttention(evaluation: SlaEvaluation): boolean {
  return evaluation.state === "at_risk" || evaluation.state === "breached";
}
