import { getAll, runTransaction } from "./db";
import { broadcastChange, onDataChange } from "./sync";
import { expireOffer, hasUnhandledExpiredOffer, nextOfferExpiry } from "@/features/orders/offer-expiry";

/**
 * Moves timed-out job offers on to the next rider. There is no server, so the
 * open tabs do it: each visible tab schedules one timer for the next expiry
 * (no polling when no offer is pending), and every order is handled inside a
 * transaction that re-checks it, so two tabs can't both re-offer the same job.
 * Hidden tabs don't sweep; an expired offer can never be accepted anyway, and
 * the next visible tab catches up.
 */

/** Grace after the expiry time, so a last-second accept is never raced. */
const GRACE_MS = 500;
let started = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

function hidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}

/** Handles every expired offer now. Returns how many orders changed. Exported for tests. */
export async function sweepExpiredOffers(now: () => Date = () => new Date()): Promise<number> {
  const candidates = (await getAll("orders")).filter((o) => hasUnhandledExpiredOffer(o, now().getTime()));
  let changed = 0;
  for (const candidate of candidates) {
    const result = await runTransaction(
      ["orders", "riders", "notifications", "audit_log", "tracking_events"],
      async (tx) => {
        const order = await tx.get("orders", candidate.id);
        if (!order) return null;
        const [riders, orders] = await Promise.all([tx.getAll("riders"), tx.getAll("orders")]);
        const applied = expireOffer(order, riders, orders, now());
        if (!applied) return null;
        tx.put("orders", applied.order);
        for (const n of applied.notifications) tx.put("notifications", n);
        for (const a of applied.audit) tx.put("audit_log", a);
        for (const e of applied.events) tx.put("tracking_events", e);
        return applied;
      },
    );
    if (!result) continue;
    changed++;
    broadcastChange("order-updated", result.order);
    for (const n of result.notifications) broadcastChange("notification-created", n);
    for (const a of result.audit) broadcastChange("audit-created", a);
  }
  return changed;
}

async function schedule(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (hidden()) return;
  const next = nextOfferExpiry(await getAll("orders"), Date.now());
  if (next === undefined) return;
  timer = setTimeout(() => void tick(), Math.max(0, next - Date.now()) + GRACE_MS);
}

async function tick(): Promise<void> {
  timer = null;
  if (running || hidden()) return;
  running = true;
  try {
    await sweepExpiredOffers();
  } catch {
    // Another tab holding the database, or a reset in progress: try again on the next change.
  } finally {
    running = false;
  }
  await schedule().catch(() => undefined);
}

/** Starts the sweeper once per tab. */
export function startOfferSweeper(): void {
  if (started || typeof window === "undefined") return;
  started = true;
  let pending: ReturnType<typeof setTimeout> | null = null;
  const reschedule = () => {
    if (pending) return;
    pending = setTimeout(() => {
      pending = null;
      void schedule().catch(() => undefined);
    }, 250);
  };
  onDataChange("order-updated", reschedule);
  onDataChange("demo-reset", reschedule);
  document.addEventListener("visibilitychange", () => {
    if (!hidden()) void tick();
  });
  void tick();
}
