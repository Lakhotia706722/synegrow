import {
  type ExceptionItem,
  type ExceptionKind,
  type ExceptionSeverity,
  type Merchant,
  type Notification,
  type Order,
  type Rider,
  FAILURE_REASON_LABELS,
  MAX_DELIVERY_ATTEMPTS,
} from "@/lib/types";
import { isOfferLive } from "@/features/riders/dispatch";
import { staffEtaAndSla } from "@/features/tracking/staff-insights";

/**
 * The platform exception queue: every order that needs an operator, with one
 * row per order and its most severe signal first. Pure; `now` is passed in.
 * SLA judgement comes from `staffEtaAndSla`, the same one the order pages use.
 */

const DAY = 86_400_000;
/** Returns and customer reports stay in the queue this long. */
export const EXCEPTION_RECENT_DAYS = 7;

const OPEN = new Set(["confirmed", "assigned", "pickedUp", "inTransit", "outForDelivery", "failed"]);

export const SEVERITY_RANK: Record<ExceptionSeverity, number> = { critical: 0, high: 1, medium: 2, low: 3 };

const KIND_SEVERITY: Record<ExceptionKind, ExceptionSeverity> = {
  max_attempts: "critical",
  failed_attempt: "high",
  sla_breached: "high",
  offer_expired: "high",
  sla_at_risk: "medium",
  unassigned: "medium",
  customer_report: "medium",
  rto: "low",
};

export const EXCEPTION_KIND_LABELS: Record<ExceptionKind, string> = {
  max_attempts: "Attempt limit reached",
  failed_attempt: "Failed delivery attempt",
  sla_breached: "SLA breached",
  sla_at_risk: "SLA at risk",
  offer_expired: "No rider accepted",
  unassigned: "Awaiting rider",
  customer_report: "Customer report",
  rto: "Returned to origin",
};

interface Signal {
  kind: ExceptionKind;
  severity: ExceptionSeverity;
  detail: string;
  since: string;
}

function minutesText(m: number): string {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h ${m % 60} min`;
  return `${Math.floor(h / 24)} days`;
}

function signalsFor(order: Order, rider: Rider | undefined, reports: Notification[], now: Date): { signals: Signal[]; sla: ReturnType<typeof staffEtaAndSla>["sla"] } {
  const nowMs = now.getTime();
  const { sla } = staffEtaAndSla(order, rider, now);
  const signals: Signal[] = [];
  const attempts = order.deliveryAttempts ?? [];
  const last = attempts[attempts.length - 1];

  if (order.status === "failed") {
    const reason = last ? FAILURE_REASON_LABELS[last.reason] : "reason not recorded";
    if (attempts.length >= MAX_DELIVERY_ATTEMPTS) {
      signals.push({
        kind: "max_attempts",
        severity: "critical",
        detail: `${attempts.length} attempts failed (last: ${reason}). Return to origin, or override with a reason.`,
        since: last?.at ?? order.updatedAt,
      });
    } else {
      signals.push({
        kind: "failed_attempt",
        severity: "high",
        detail: `Attempt ${attempts.length || 1} of ${MAX_DELIVERY_ATTEMPTS} failed: ${reason}.`,
        since: last?.at ?? order.updatedAt,
      });
    }
  }

  if (OPEN.has(order.status)) {
    if (sla.state === "breached") {
      const sev = sla.severity === "severe" ? "critical" : sla.severity === "moderate" ? "high" : "medium";
      signals.push({
        kind: "sla_breached",
        severity: sev,
        detail: `Past the delivery promise by ${minutesText(sla.minutesLate ?? 0)}.`,
        since: sla.deadline ?? order.updatedAt,
      });
    } else if (sla.state === "at_risk" && order.status !== "failed") {
      signals.push({
        kind: "sla_at_risk",
        severity: KIND_SEVERITY.sla_at_risk,
        detail:
          sla.reason === "eta_after_deadline"
            ? "The estimated arrival is after the delivery promise."
            : `${minutesText(sla.minutesToDeadline ?? 0)} left before the delivery promise.`,
        since: order.updatedAt,
      });
    }
  }

  if (order.status === "confirmed") {
    if (order.offer && !isOfferLive(order.offer, nowMs)) {
      signals.push({
        kind: "offer_expired",
        severity: KIND_SEVERITY.offer_expired,
        detail: `${order.offer.passedBy.length} rider(s) passed or let the offer expire. Offer it to a rider or assign one.`,
        since: order.offer.expiresAt,
      });
    } else if (!order.offer) {
      signals.push({
        kind: "unassigned",
        severity: KIND_SEVERITY.unassigned,
        detail: "Confirmed, but no rider has been offered the job yet.",
        since: order.updatedAt,
      });
    }
  }

  const recentCutoff = nowMs - EXCEPTION_RECENT_DAYS * DAY;
  if (order.status === "rto" && new Date(order.updatedAt).getTime() >= recentCutoff) {
    signals.push({
      kind: "rto",
      severity: KIND_SEVERITY.rto,
      detail: `Returned to origin after ${attempts.length} attempt(s).`,
      since: order.updatedAt,
    });
  }

  const recentReports = reports.filter((n) => new Date(n.createdAt).getTime() >= recentCutoff);
  const latest = recentReports.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (latest) {
    signals.push({
      kind: "customer_report",
      severity: KIND_SEVERITY.customer_report,
      detail: `${recentReports.length} customer report(s). Latest: ${latest.title}.`,
      since: latest.createdAt,
    });
  }

  signals.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity]);
  return { signals, sla };
}

export function buildExceptionQueue(input: {
  orders: Order[];
  riders: Rider[];
  merchants: Merchant[];
  notifications: Notification[];
  now: Date;
}): ExceptionItem[] {
  const riderById = new Map(input.riders.map((r) => [r.id, r]));
  const merchantById = new Map(input.merchants.map((m) => [m.id, m]));
  const reportsByOrder = new Map<string, Notification[]>();
  for (const n of input.notifications) {
    if (n.type !== "customer_report" || !n.entityId) continue;
    const list = reportsByOrder.get(n.entityId);
    if (list) list.push(n);
    else reportsByOrder.set(n.entityId, [n]);
  }

  const items: ExceptionItem[] = [];
  for (const order of input.orders) {
    const rider = order.riderId ? riderById.get(order.riderId) : undefined;
    const { signals, sla } = signalsFor(order, rider, reportsByOrder.get(order.id) ?? [], input.now);
    const top = signals[0];
    if (!top) continue;
    items.push({
      orderId: order.id,
      awb: order.awb,
      merchantId: order.merchantId,
      merchantName: merchantById.get(order.merchantId)?.businessName ?? order.merchantId,
      city: order.deliveryAddress.city,
      serviceType: order.serviceType,
      status: order.status,
      version: order.version ?? 1,
      kind: top.kind,
      kinds: signals.map((s) => s.kind),
      severity: top.severity,
      title: EXCEPTION_KIND_LABELS[top.kind],
      detail: signals.map((s) => s.detail).join(" "),
      since: top.since,
      attempts: order.deliveryAttempts?.length ?? 0,
      riderId: order.riderId,
      sla,
      acknowledged: !!order.ops?.acknowledgedAt,
      escalated: !!order.ops?.escalatedAt,
      escalationNote: order.ops?.escalationNote,
    });
  }

  return items.sort(
    (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || a.since.localeCompare(b.since),
  );
}
