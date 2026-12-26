import {
  type PublicNotice,
  type PublicStage,
  type PublicTrackingView,
  type TimelineEntryKind,
  type VehicleType,
} from "@/lib/types";

/*
 * Wording and step layout for the public tracking page. Pure: every function
 * takes the public view (already privacy-filtered by the API) and `now`.
 */

export const STAGE_HEADLINES: Record<PublicStage, string> = {
  placed: "Order placed",
  confirmed: "Order confirmed",
  pickup_scheduled: "Pickup scheduled",
  picked_up: "Picked up",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  reattempt_out_for_delivery: "Out for delivery again",
  attempt_failed: "Delivery attempt failed",
  delivered: "Delivered",
  returned: "Returned to seller",
  cancelled: "Cancelled",
};

export type StageTone = "progress" | "success" | "warning" | "danger" | "neutral";

export function stageTone(stage: PublicStage): StageTone {
  switch (stage) {
    case "delivered":
      return "success";
    case "attempt_failed":
    case "reattempt_out_for_delivery":
      return "warning";
    case "returned":
    case "cancelled":
      return "danger";
    case "placed":
      return "neutral";
    default:
      return "progress";
  }
}

export interface NoticeCopy {
  tone: "warning" | "danger" | "info";
  title: string;
  body: string;
}

export function noticeCopy(notice: PublicNotice, view: PublicTrackingView): NoticeCopy {
  const late = view.sla.minutesLate;
  switch (notice) {
    case "pickup_delayed":
      return { tone: "warning", title: "Pickup is running late", body: "The seller's pickup is taking longer than planned. Your estimate below has been updated." };
    case "delivery_delayed":
      return {
        tone: "warning",
        title: "Your delivery is running late",
        body:
          late && late > 0
            ? `It's about ${formatMinutes(late)} past the promised time. We've updated your estimate below.`
            : "It may arrive after the promised time. We've updated your estimate below.",
      };
    case "delivered_late":
      return { tone: "info", title: "Delivered later than promised", body: "Sorry for the wait. You can report a problem below if something isn't right." };
    case "attempt_failed":
      return {
        tone: "warning",
        title: "We couldn't deliver your package",
        body: `Delivery attempt ${view.attempts.failed} of ${view.attempts.max} didn't succeed. The seller will arrange the next step.`,
      };
    case "reattempt_scheduled":
      return { tone: "info", title: "Trying again", body: `Your package is on its way for attempt ${view.attempts.failed + 1} of ${view.attempts.max}.` };
    case "max_attempts_reached":
      return { tone: "danger", title: "No delivery attempts left", body: "The package will be returned to the seller. Contact the seller to arrange a new delivery." };
    case "returned":
      return { tone: "danger", title: "Returned to the seller", body: "This package went back to the seller. Contact them about a refund or a new delivery." };
    case "cancelled":
      return { tone: "danger", title: "This order was cancelled", body: "It won't be delivered. Contact the seller if you didn't expect this." };
  }
}

// ── Progress steps ───────────────────────────────────────────────────────────

export type ProgressStepState = "completed" | "current" | "upcoming" | "failed";

export interface ProgressStep {
  key: string;
  label: string;
  state: ProgressStepState;
  at?: string;
}

const PATH: { key: TimelineEntryKind; label: string }[] = [
  { key: "confirmed", label: "Order confirmed" },
  { key: "assigned", label: "Pickup scheduled" },
  { key: "pickedUp", label: "Picked up" },
  { key: "inTransit", label: "In transit" },
  { key: "outForDelivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

/** How far along the normal path the shipment got, from its recorded steps (-1 = not even confirmed). */
function reachedIndex(view: PublicTrackingView): number {
  let reached = -1;
  for (const entry of view.timeline) {
    if (entry.state !== "completed" && entry.state !== "current") continue;
    const kind = entry.kind === "reattempt" ? "outForDelivery" : entry.kind;
    const i = PATH.findIndex((p) => p.key === kind);
    if (i > reached) reached = i;
  }
  return reached;
}

function stepTime(view: PublicTrackingView, key: TimelineEntryKind): string | undefined {
  const matches = view.timeline.filter((e) => (e.kind === key || (key === "outForDelivery" && e.kind === "reattempt")) && e.at);
  return matches[matches.length - 1]?.at;
}

/**
 * Six steps along the normal path. Shipments that leave the path (a failed
 * attempt, a return, a cancellation) end on a step that says so, instead of
 * pretending the remaining steps are still ahead.
 */
export function progressSteps(view: PublicTrackingView): ProgressStep[] {
  const reached = reachedIndex(view);
  const steps: ProgressStep[] = PATH.map((p, i) => ({
    key: p.key,
    label: p.label,
    state: i <= reached ? "completed" : "upcoming",
    at: i <= reached ? stepTime(view, p.key) : undefined,
  }));

  switch (view.stage) {
    case "delivered":
      return steps.map((s) => ({ ...s, state: "completed" }));
    case "attempt_failed":
      steps[4] = { ...steps[4]!, label: "Delivery attempt failed", state: "failed", at: stepTime(view, "failed") };
      return steps;
    case "returned":
      return [
        ...steps.slice(0, 5).map((s) => ({ ...s, state: s.state === "upcoming" ? ("upcoming" as const) : ("completed" as const) })),
        { key: "rto", label: "Returned to seller", state: "failed", at: stepTime(view, "rto") },
      ];
    case "cancelled": {
      const done = steps.slice(0, Math.max(reached, 0) + 1).filter((s) => s.state === "completed");
      return [...done, { key: "cancelled", label: "Cancelled", state: "failed", at: stepTime(view, "cancelled") }];
    }
    default: {
      // The step after the last one reached is where the shipment is now.
      const current = Math.min(reached + 1, steps.length - 1);
      if (view.stage === "out_for_delivery" || view.stage === "reattempt_out_for_delivery") {
        steps[4] = { ...steps[4]!, state: "current", label: view.stage === "reattempt_out_for_delivery" ? "Out for delivery again" : "Out for delivery" };
        return steps;
      }
      if (steps[current]?.state === "upcoming") steps[current] = { ...steps[current]!, state: "current" };
      return steps;
    }
  }
}

// ── ETA wording ──────────────────────────────────────────────────────────────

export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

export type EtaDisplay =
  | { kind: "countdown"; arrivalAt: string; minutesLeft: number; confidence: "high" | "medium" | "low" }
  | { kind: "arriving"; arrivalAt: string }
  | { kind: "delivered"; at?: string }
  | { kind: "none"; reason: "ended" | "insufficient" };

/**
 * What to show for the arrival estimate. No countdown once the shipment ended,
 * and none when the estimate has no basis. A countdown that has run out reads
 * "arriving soon" rather than going negative.
 */
export function etaDisplay(view: PublicTrackingView, now: Date): EtaDisplay {
  if (view.stage === "delivered") return { kind: "delivered", at: view.deliveredAt };
  if (view.eta.kind === "completed" || view.eta.kind === "not_applicable") return { kind: "none", reason: "ended" };
  if (view.eta.kind !== "estimate" || !view.eta.arrivalAt) return { kind: "none", reason: "insufficient" };
  const arrival = new Date(view.eta.arrivalAt).getTime();
  if (!Number.isFinite(arrival)) return { kind: "none", reason: "insufficient" };
  const minutesLeft = Math.round((arrival - now.getTime()) / 60_000);
  if (minutesLeft <= 1) return { kind: "arriving", arrivalAt: view.eta.arrivalAt };
  return { kind: "countdown", arrivalAt: view.eta.arrivalAt, minutesLeft, confidence: view.eta.confidence ?? "low" };
}

export const SLA_LABELS: Partial<Record<PublicTrackingView["sla"]["state"], { label: string; tone: StageTone }>> = {
  on_time: { label: "Delivered on time", tone: "success" },
  late: { label: "Delivered late", tone: "warning" },
  on_track: { label: "On time", tone: "success" },
  at_risk: { label: "May be late", tone: "warning" },
  breached: { label: "Running late", tone: "danger" },
};

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  bike: "Motorbike",
  scooter: "Scooter",
  van: "Van",
};

export function destinationText(view: PublicTrackingView): string {
  const { area, city, pinCode } = view.destination;
  return [area, city, pinCode].filter(Boolean).join(", ");
}

/** "Updated 2 min ago" style text from an ISO time. */
export function relativeTime(iso: string | undefined, now: Date): string | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return undefined;
  const mins = Math.round((now.getTime() - t) / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
}
