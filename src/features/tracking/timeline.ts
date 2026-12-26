import {
  type Order,
  type OrderStatus,
  type TimelineAudience,
  type TimelineEntry,
  type TimelineEntryKind,
  type TimelineEntryState,
  type TrackingEvent,
  FAILURE_REASON_LABELS,
} from "@/lib/types";

/**
 * Turns an order's tracking events into presentation-ready timeline entries.
 * Rendering lives in `components/orders/order-timeline.tsx`; this module only
 * decides what each audience may see and in what order.
 *
 * Privacy for the `public` audience is enforced here, not by hiding things in
 * the component: internal events are dropped, titles are fixed wording rather
 * than raw event text (which can name the rider), and failure reasons are left out.
 * The `rider` audience also gets no internal events.
 * Callers serving customers must still pass only data the API allows them.
 */

/** The normal path of a delivery, in order. */
export const DELIVERY_PATH = [
  "created",
  "confirmed",
  "assigned",
  "pickedUp",
  "inTransit",
  "outForDelivery",
  "delivered",
] as const satisfies readonly OrderStatus[];

const PUBLIC_TITLES: Record<TimelineEntryKind, string> = {
  created: "Order placed",
  confirmed: "Order confirmed",
  assigned: "Rider assigned",
  pickedUp: "Picked up",
  inTransit: "In transit",
  outForDelivery: "Out for delivery",
  reattempt: "Out for delivery again",
  delivered: "Delivered",
  failed: "Delivery attempt unsuccessful",
  cancelled: "Order cancelled",
  rto: "Returned to sender",
  note: "Operations note",
};

const INTERNAL_TITLES: Record<TimelineEntryKind, string> = {
  ...PUBLIC_TITLES,
  reattempt: "Reattempt: out for delivery",
  failed: "Delivery attempt failed",
  rto: "Returned to origin (RTO)",
};

const TERMINAL = new Set<OrderStatus>(["delivered", "cancelled", "rto"]);
const FAILURE_KINDS = new Set<TimelineEntryKind>(["failed", "cancelled", "rto"]);

export interface TimelineOptions {
  audience: TimelineAudience;
}

function validTime(iso: string | undefined): number | undefined {
  if (!iso) return undefined;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? t : undefined;
}

function pathIndex(kind: TimelineEntryKind): number {
  const k = kind === "reattempt" ? "outForDelivery" : kind;
  return (DELIVERY_PATH as readonly string[]).indexOf(k);
}

/**
 * Events sorted oldest first. An event with a missing or invalid timestamp
 * keeps its place after the event recorded before it, so a bad record never
 * jumps to the top or bottom.
 */
export function sortEvents(events: readonly TrackingEvent[]): TrackingEvent[] {
  let carry = Number.NEGATIVE_INFINITY;
  return events
    .map((event, index) => {
      const t = validTime(event.timestamp);
      if (t !== undefined) carry = t;
      return { event, key: t ?? carry, index };
    })
    .sort((a, b) => a.key - b.key || a.index - b.index)
    .map((x) => x.event);
}

export function buildTimeline(
  order: Pick<Order, "status" | "createdAt">,
  events: readonly TrackingEvent[],
  { audience }: TimelineOptions,
): TimelineEntry[] {
  const isPublic = audience === "public";
  const titles = isPublic ? PUBLIC_TITLES : INTERNAL_TITLES;
  // Internal events can mention other riders (declined offers, reassignments),
  // so riders get only the public ones; they still see descriptions and reasons.
  const seesInternal = audience === "merchant" || audience === "admin";
  const visible = events.filter(
    (e) => seesInternal || ((e.visibility ?? "public") === "public" && e.kind !== "note"),
  );
  const sorted = sortEvents(visible);

  const recorded: TimelineEntry[] = [];
  let previousKind: TimelineEntryKind | undefined;
  for (const event of sorted) {
    if (event.kind === "note") {
      const noteAt = validTime(event.timestamp);
      recorded.push({
        id: event.id,
        kind: "note",
        state: "completed",
        title: titles.note,
        ...(noteAt !== undefined ? { at: new Date(noteAt).toISOString() } : {}),
        ...(event.description ? { description: event.description } : {}),
      });
      continue;
    }
    const kind: TimelineEntryKind =
      event.status === "outForDelivery" && previousKind === "failed" ? "reattempt" : event.status;
    const at = validTime(event.timestamp);
    recorded.push({
      id: event.id,
      kind,
      state: FAILURE_KINDS.has(kind) ? "failed" : "completed",
      title: titles[kind],
      ...(at !== undefined ? { at: new Date(at).toISOString() } : {}),
      ...(!isPublic && event.description ? { description: event.description } : {}),
      ...(!isPublic && event.reason ? { reason: FAILURE_REASON_LABELS[event.reason] } : {}),
    });
    previousKind = kind;
  }

  // Steps the order has passed without a visible event (older records, or
  // internal-only events hidden from this audience) still appear, untimed.
  const currentIndex = pathIndex(order.status);
  const reachedIndex = Math.max(currentIndex, ...recorded.map((e) => pathIndex(e.kind)));
  const entries = [...recorded];
  for (let i = 0; i <= reachedIndex; i++) {
    const kind = DELIVERY_PATH[i];
    if (!kind || entries.some((e) => e.kind === kind || (kind === "outForDelivery" && e.kind === "reattempt"))) continue;
    const created = kind === "created" ? validTime(order.createdAt) : undefined;
    const synthesized: TimelineEntry = {
      id: `step-${kind}`,
      kind,
      state: "completed",
      title: titles[kind],
      ...(created !== undefined ? { at: new Date(created).toISOString() } : {}),
    };
    const before = entries.findIndex((e) => pathIndex(e.kind) > i);
    if (before === -1) entries.push(synthesized);
    else entries.splice(before, 0, synthesized);
  }

  // The latest entry is where the order is now, unless the journey is over.
  const last = [...entries].reverse().find((e) => e.kind !== "note");
  if (last && !TERMINAL.has(order.status) && last.state !== "failed") {
    last.state = "current";
  }

  // Steps still ahead. After a failed attempt the next step isn't decided yet
  // (reattempt or return), so nothing is promised.
  if (!TERMINAL.has(order.status) && order.status !== "failed" && currentIndex >= 0) {
    for (const kind of DELIVERY_PATH.slice(currentIndex + 1)) {
      entries.push({ id: `upcoming-${kind}`, kind, state: "upcoming", title: titles[kind] });
    }
  }

  return entries;
}

/** Count of entries in each state, for summaries and accessible descriptions. */
export function timelineProgress(entries: readonly TimelineEntry[]): Record<TimelineEntryState, number> {
  const counts: Record<TimelineEntryState, number> = { completed: 0, current: 0, upcoming: 0, failed: 0 };
  for (const e of entries) counts[e.state] += 1;
  return counts;
}
