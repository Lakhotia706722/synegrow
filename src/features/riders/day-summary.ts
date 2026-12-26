import { type RiderTaskView } from "@/lib/types";

/**
 * What the rider dashboard shows about the rider's day, worked out from their
 * own task list (the API already limits it to their jobs and live offers).
 * Pure; `now` is passed in. "Today" is the device's local calendar day.
 */

export interface RiderDaySummary {
  offers: RiderTaskView[];
  pendingPickups: number;
  pendingDrops: number;
  deliveredToday: number;
  failedToday: number;
  /** The job to work on now: a drop-off already under way first, then a pickup. */
  activeTrip: RiderTaskView | null;
  /** Across every job in the list. */
  deliveredTotal: number;
  failedTotal: number;
  /** Delivered ÷ (delivered + failed by this rider), 0–100; null with nothing finished yet. */
  successRate: number | null;
}

const DROP_ORDER = ["outForDelivery", "inTransit", "pickedUp"] as const;

function isSameLocalDay(iso: string | undefined, now: Date): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return (
    Number.isFinite(d.getTime()) &&
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function failedByRider(t: RiderTaskView): boolean {
  return !!t.lastAttempt?.byYou && (t.status === "failed" || t.status === "rto");
}

export function riderDaySummary(tasks: readonly RiderTaskView[], now: Date): RiderDaySummary {
  const nowMs = now.getTime();
  const offers = tasks.filter((t) => t.stage === "offer" && (!t.offerExpiresAt || new Date(t.offerExpiresAt).getTime() > nowMs));
  const pickups = tasks.filter((t) => t.stage === "pickup");
  const drops = tasks.filter((t) => t.stage === "dropoff");
  const delivered = tasks.filter((t) => t.status === "delivered");
  const failed = tasks.filter(failedByRider);

  const byPromise = (a: RiderTaskView, b: RiderTaskView) =>
    (a.promisedBy ?? "9999").localeCompare(b.promisedBy ?? "9999");
  const drop = [...drops].sort(
    (a, b) =>
      DROP_ORDER.indexOf(a.status as (typeof DROP_ORDER)[number]) -
        DROP_ORDER.indexOf(b.status as (typeof DROP_ORDER)[number]) || byPromise(a, b),
  )[0];
  const pickup = [...pickups].sort(byPromise)[0];

  const finished = delivered.length + failed.length;
  return {
    offers,
    pendingPickups: pickups.length,
    pendingDrops: drops.length,
    deliveredToday: delivered.filter((t) => isSameLocalDay(t.deliveredAt ?? t.updatedAt, now)).length,
    failedToday: failed.filter((t) => isSameLocalDay(t.lastAttempt?.at, now)).length,
    activeTrip: drop ?? pickup ?? null,
    deliveredTotal: delivered.length,
    failedTotal: failed.length,
    successRate: finished === 0 ? null : Math.round((delivered.length / finished) * 1000) / 10,
  };
}

/** Task-list tabs on the rider dashboard. */
export type RiderTaskFilter = "active" | "pickups" | "deliveries" | "completed" | "failed";

export function filterRiderTasks(tasks: readonly RiderTaskView[], filter: RiderTaskFilter): RiderTaskView[] {
  switch (filter) {
    case "active":
      return tasks.filter((t) => t.stage === "pickup" || t.stage === "dropoff");
    case "pickups":
      return tasks.filter((t) => t.stage === "pickup");
    case "deliveries":
      return tasks.filter((t) => t.stage === "dropoff");
    case "completed":
      return tasks.filter((t) => t.status === "delivered");
    case "failed":
      return tasks.filter((t) => t.stage === "done" && t.status !== "delivered");
  }
}

export type RiderTaskSort = "promise" | "recent";

export function sortRiderTasks(tasks: readonly RiderTaskView[], sort: RiderTaskSort): RiderTaskView[] {
  const copy = [...tasks];
  if (sort === "promise") {
    return copy.sort((a, b) => (a.promisedBy ?? "9999").localeCompare(b.promisedBy ?? "9999"));
  }
  return copy.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
