import {
  type AuditAction,
  type AuditEntry,
  type DeliveryAttempt,
  type Notification,
  type Order,
  type OrderStatus,
  type Rider,
  type TrackingEvent,
  type UserRole,
  FAILURE_REASON_LABELS,
  MAX_DELIVERY_ATTEMPTS,
} from "@/lib/types";
import { type OrderAction } from "@/lib/validations/order-action";
import { canTransition, transition } from "./state-machine";
import { createNotification, onOrderStatusChange } from "@/features/notifications/service";
import { newId } from "@/lib/mock/id";
import { createAuditEntry } from "@/features/admin/audit";
import {
  activeJobCount,
  closedOffer,
  eligibleRiders,
  isOfferLive,
  makeOffer,
  releaseFromJob,
} from "@/features/riders/dispatch";

/** The signed-in user performing an action, as resolved from the session. */
export interface ActionCaller {
  userId: string;
  role: UserRole;
  merchantId?: string;
  riderId?: string;
}

export class OrderActionError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "OrderActionError";
  }
}

export interface ActionContext {
  order: Order;
  caller: ActionCaller;
  /** Every rider; read inside the same transaction as the order. */
  riders: Rider[];
  /** Every order; used for live offers and riders' other active jobs. */
  orders: Order[];
  now: Date;
}

export interface ActionResult {
  order: Order;
  riders: Rider[];
  events: TrackingEvent[];
  notifications: Notification[];
  audit: AuditEntry[];
}

type Who = "merchant" | "admin" | "rider-assigned" | "rider-offered";

/** Who may perform each action. Merchants can no longer drive rider steps. */
const ALLOWED: Record<OrderAction["type"], readonly Who[]> = {
  confirm: ["merchant", "admin"],
  "request-rider": ["merchant", "admin"],
  assign: ["admin"],
  "accept-offer": ["rider-offered"],
  "decline-offer": ["rider-offered"],
  pickup: ["rider-assigned"],
  "start-transit": ["rider-assigned"],
  "out-for-delivery": ["rider-assigned"],
  deliver: ["rider-assigned"],
  fail: ["rider-assigned"],
  reattempt: ["merchant", "admin"],
  rto: ["merchant", "admin"],
  cancel: ["merchant", "admin"],
  offer: ["admin"],
  reassign: ["admin"],
  acknowledge: ["admin"],
  escalate: ["admin"],
};

function relationOf(order: Order, caller: ActionCaller): Who[] {
  const rel: Who[] = [];
  if (caller.role === "admin") rel.push("admin");
  if (caller.role === "merchant" && caller.merchantId === order.merchantId) rel.push("merchant");
  if (caller.role === "rider" && caller.riderId) {
    if (order.riderId === caller.riderId) rel.push("rider-assigned");
    if (order.offer?.riderId === caller.riderId) rel.push("rider-offered");
  }
  return rel;
}

function fail(code: string, message: string, status: number): never {
  throw new OrderActionError(code, message, status);
}

/**
 * Applies one lifecycle action to an order. Pure: it returns every record to
 * write (order, riders, events, notifications, audit entries) and throws
 * `OrderActionError` for anything not allowed. The caller must run it inside a
 * single read-modify-write transaction so the version check is atomic.
 */
export function applyOrderAction(ctx: ActionContext, action: OrderAction): ActionResult {
  const { caller, now } = ctx;
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const relation = relationOf(ctx.order, caller);

  // Not your order at all: answer as if it doesn't exist.
  if (relation.length === 0) fail("NOT_FOUND", "Order not found", 404);

  // Version before permission: a repeated tap (say, a second "Accept") should
  // hear "this changed, reload", not "you aren't allowed".
  const currentVersion = ctx.order.version ?? 1;
  if (action.expectedVersion !== currentVersion) {
    fail("STALE_VERSION", `This order changed (version ${currentVersion}); reload and try again`, 409);
  }
  if (!ALLOWED[action.type].some((w) => relation.includes(w))) {
    fail("FORBIDDEN", `You are not allowed to ${action.type} this order`, 403);
  }

  const isAdmin = relation.includes("admin");
  const actor = caller.role === "rider" ? (caller.riderId ?? caller.userId) : caller.role;
  const riderById = new Map(ctx.riders.map((r) => [r.id, r]));
  const riderWrites = new Map<string, Rider>();
  const events: TrackingEvent[] = [];
  const notifications: Notification[] = [];
  const audit: AuditEntry[] = [];
  let order = ctx.order;

  const move = (to: OrderStatus, description: string, extra?: Partial<TrackingEvent>) => {
    if (!canTransition(order.status, to)) {
      fail("INVALID_TRANSITION", `Cannot move an order from ${order.status} to ${to}`, 409);
    }
    const from = order.status;
    const result = transition(order, to, actor, description);
    order = result.order;
    events.push({ ...result.event, ...extra });
    const notif = onOrderStatusChange(order, from, to);
    if (notif) notifications.push(notif);
  };

  const requireStatus = (status: OrderStatus) => {
    if (order.status !== status) {
      fail("INVALID_TRANSITION", `This action needs status ${status}; the order is ${order.status}`, 409);
    }
  };

  /** Admin actions are always audited; riders only for answering offers. */
  const recordAudit = (auditAction: AuditAction, summary: string, reason?: string) => {
    const riderOfferAnswer = caller.role === "rider" && auditAction.startsWith("offer.");
    if (!isAdmin && !riderOfferAnswer) return;
    audit.push(
      createAuditEntry({
        actorUserId: caller.userId,
        actorRole: caller.role,
        action: auditAction,
        entityType: "order",
        entityId: order.id,
        summary,
        reason,
        at: now,
      }),
    );
  };

  /** Internal operations note: recorded on the timeline for staff, no status change. */
  const note = (description: string) => {
    const id = newId("TRK");
    events.push({
      id,
      orderId: order.id,
      status: order.status,
      timestamp: nowIso,
      description,
      actor,
      visibility: "internal",
      kind: "note",
    });
    order = { ...order, timeline: [...order.timeline, id] };
  };

  const offerNotification = (riderId: string) =>
    createNotification({
      type: "rider_assigned",
      title: `New delivery offer ${order.awb}`,
      body: "Accept within 30 seconds to take this job.",
      entityId: order.id,
      entityType: "order",
      recipients: [{ role: "rider", riderId }],
    });

  const releaseAssignedRider = (delivered: boolean) => {
    if (!order.riderId) return;
    const rider = riderWrites.get(order.riderId) ?? riderById.get(order.riderId);
    if (!rider) return;
    riderWrites.set(rider.id, releaseFromJob(rider, activeJobCount(rider.id, ctx.orders, order.id), delivered));
  };

  const offerNext = (extraPassed: string[]) => {
    const probe = { ...order, offer: order.offer ? { ...order.offer, passedBy: [...order.offer.passedBy, ...extraPassed] } : undefined };
    const next = eligibleRiders(probe, ctx.riders, ctx.orders, nowMs)[0];
    if (!next) {
      order = { ...order, offer: closedOffer(order, nowMs, extraPassed) };
      return null;
    }
    order = { ...order, offer: makeOffer(order, next.id, nowMs, extraPassed) };
    notifications.push(offerNotification(next.id));
    return next;
  };

  /** Nobody left to offer the job to: tell the merchant and the admins. */
  const notifyUnassigned = () => {
    notifications.push(
      createNotification({
        type: "order_unassigned",
        title: `No rider accepted ${order.awb}`,
        body: "Every nearby available rider passed on this job. Try finding a rider again shortly.",
        entityId: order.id,
        entityType: "order",
        recipients: [{ role: "merchant", merchantId: order.merchantId }, { role: "admin" }],
      }),
    );
  };

  const assignTo = (rider: Rider, description: string) => {
    if (rider.status !== "available") {
      fail("RIDER_UNAVAILABLE", `Rider ${rider.name} is not available`, 409);
    }
    move("assigned", description);
    order = { ...order, riderId: rider.id, offer: undefined };
    riderWrites.set(rider.id, { ...rider, status: "busy" });
  };

  switch (action.type) {
    case "confirm": {
      move("confirmed", "Order confirmed");
      recordAudit("order.confirm", "created → confirmed");
      break;
    }

    case "request-rider": {
      requireStatus("confirmed");
      if (isOfferLive(order.offer, nowMs)) {
        fail("OFFER_PENDING", "A rider is already considering this order", 409);
      }
      // An offer that ran out counts as a pass for that rider.
      const expired = order.offer?.riderId ? [order.offer.riderId] : [];
      if (!offerNext(expired)) fail("NO_RIDER_AVAILABLE", "No available rider near the pickup address", 409);
      break;
    }

    case "assign": {
      requireStatus("confirmed");
      const rider = riderById.get(action.riderId) ?? fail("RIDER_NOT_FOUND", "Rider not found", 404);
      assignTo(rider, `Assigned to rider ${rider.name} by admin`);
      recordAudit("order.assign", `confirmed → assigned (${rider.id})`);
      break;
    }

    case "accept-offer": {
      requireStatus("confirmed");
      if (!isOfferLive(order.offer, nowMs)) fail("OFFER_EXPIRED", "This offer has expired", 409);
      const rider = riderById.get(caller.riderId!) ?? fail("RIDER_NOT_FOUND", "Rider not found", 404);
      assignTo(rider, `Accepted by rider ${rider.name}`);
      recordAudit("offer.accept", `Offer accepted by ${rider.id}`);
      break;
    }

    case "decline-offer": {
      requireStatus("confirmed");
      if (!isOfferLive(order.offer, nowMs)) fail("OFFER_EXPIRED", "This offer has expired", 409);
      const next = offerNext([caller.riderId!]);
      recordAudit("offer.decline", `Offer declined by ${caller.riderId}`);
      if (!next) notifyUnassigned();
      break;
    }

    case "pickup": {
      requireStatus("assigned");
      if (action.otp !== order.pickupOtp) fail("INVALID_OTP", "Pickup OTP does not match", 422);
      move("pickedUp", "Package picked up (OTP verified)");
      order = { ...order, pickedUpAt: nowIso };
      break;
    }

    case "start-transit":
      move("inTransit", "Package in transit");
      break;

    case "out-for-delivery":
      move("outForDelivery", "Out for delivery");
      break;

    case "deliver": {
      requireStatus("outForDelivery");
      if (action.otp !== order.deliveryOtp) fail("INVALID_OTP", "Delivery OTP does not match", 422);
      move("delivered", "Package delivered (OTP verified)");
      order = {
        ...order,
        deliveredAt: nowIso,
        proofOfDelivery: { method: "otp", at: nowIso, riderId: order.riderId ?? actor },
      };
      releaseAssignedRider(true);
      break;
    }

    case "fail": {
      const attempts = order.deliveryAttempts ?? [];
      const attempt: DeliveryAttempt = {
        attempt: attempts.length + 1,
        at: nowIso,
        reason: action.reason,
        note: action.note || undefined,
        riderId: order.riderId,
      };
      const label = FAILURE_REASON_LABELS[action.reason];
      move("failed", `Delivery attempt ${attempt.attempt} failed — ${label}${attempt.note ? `: ${attempt.note}` : ""}`, {
        reason: action.reason,
      });
      order = { ...order, deliveryAttempts: [...attempts, attempt] };
      releaseAssignedRider(false);
      break;
    }

    case "reattempt": {
      requireStatus("failed");
      const made = order.deliveryAttempts?.length ?? 0;
      const overLimit = made >= MAX_DELIVERY_ATTEMPTS;
      if (overLimit) {
        if (!isAdmin) {
          fail("MAX_ATTEMPTS_REACHED", `${MAX_DELIVERY_ATTEMPTS} attempts made; return to origin or ask an admin`, 409);
        }
        if (!action.override || !action.overrideReason) {
          fail("OVERRIDE_REQUIRED", "Reattempting past the limit needs an override with a reason", 409);
        }
      }
      // Same rider if they are free, otherwise the best eligible rider.
      const previous = order.riderId ? (riderWrites.get(order.riderId) ?? riderById.get(order.riderId)) : undefined;
      const rider =
        previous?.status === "available"
          ? previous
          : eligibleRiders({ ...order, offer: undefined }, ctx.riders, ctx.orders, nowMs)[0];
      if (!rider) fail("NO_RIDER_AVAILABLE", "No available rider for a reattempt", 409);
      move("outForDelivery", `Reattempt ${made + 1} dispatched`);
      order = { ...order, riderId: rider.id };
      riderWrites.set(rider.id, { ...rider, status: "busy" });
      if (overLimit) recordAudit("order.reattempt_override", `failed → outForDelivery past ${MAX_DELIVERY_ATTEMPTS} attempts`, action.overrideReason);
      else recordAudit("order.reattempt", "failed → outForDelivery");
      break;
    }

    case "rto": {
      move("rto", "Return to origin initiated");
      recordAudit("order.rto", "failed → rto");
      break;
    }

    case "offer": {
      requireStatus("confirmed");
      if (isOfferLive(order.offer, nowMs)) {
        fail("OFFER_PENDING", "A rider is already considering this order", 409);
      }
      const rider = riderById.get(action.riderId) ?? fail("RIDER_NOT_FOUND", "Rider not found", 404);
      // A chosen rider may have passed before; an admin asking again is deliberate.
      const probe = { ...order, offer: order.offer ? { ...order.offer, passedBy: order.offer.passedBy.filter((id) => id !== rider.id) } : undefined };
      if (!eligibleRiders(probe, ctx.riders, ctx.orders, nowMs).some((r) => r.id === rider.id)) {
        fail("RIDER_NOT_ELIGIBLE", `${rider.name} can't take this job now (offline, busy elsewhere, another city, or holding another offer)`, 409);
      }
      order = { ...probe, offer: makeOffer(probe, rider.id, nowMs) };
      notifications.push(offerNotification(rider.id));
      note(`Offer sent to rider ${rider.name} by admin`);
      recordAudit("order.offer", `Offer sent to ${rider.id}`);
      break;
    }

    case "reassign": {
      requireStatus("assigned");
      const rider = riderById.get(action.riderId) ?? fail("RIDER_NOT_FOUND", "Rider not found", 404);
      if (rider.id === order.riderId) fail("SAME_RIDER", "The order is already with this rider", 409);
      if (rider.status !== "available") fail("RIDER_UNAVAILABLE", `Rider ${rider.name} is not available`, 409);
      const previousId = order.riderId;
      releaseAssignedRider(false);
      order = { ...order, riderId: rider.id };
      riderWrites.set(rider.id, { ...rider, status: "busy" });
      note(`Reassigned from rider ${previousId ?? "none"} to ${rider.name} by admin`);
      notifications.push(
        createNotification({
          type: "order_assigned",
          title: `Job ${order.awb} assigned to you`,
          body: "An admin assigned this pickup to you.",
          entityId: order.id,
          entityType: "order",
          recipients: [{ role: "rider", riderId: rider.id }],
        }),
      );
      recordAudit("order.reassign", `${previousId ?? "none"} → ${rider.id}`);
      break;
    }

    case "acknowledge": {
      if (order.ops?.acknowledgedAt) fail("ALREADY_ACKNOWLEDGED", "This exception was already acknowledged", 409);
      order = { ...order, ops: { ...order.ops, acknowledgedAt: nowIso, acknowledgedBy: caller.userId } };
      note(`Exception acknowledged by admin${action.note ? `: ${action.note}` : ""}`);
      recordAudit("order.acknowledge", `Acknowledged at ${order.status}`, action.note || undefined);
      break;
    }

    case "escalate": {
      if (order.ops?.escalatedAt) fail("ALREADY_ESCALATED", "This exception was already escalated", 409);
      order = {
        ...order,
        ops: { ...order.ops, escalatedAt: nowIso, escalatedBy: caller.userId, escalationNote: action.note },
      };
      note(`Escalated by admin: ${action.note}`);
      notifications.push(
        createNotification({
          type: "order_escalated",
          title: `Order ${order.awb} escalated`,
          body: `Synegrow operations escalated this order: ${action.note}`,
          entityId: order.id,
          entityType: "order",
          recipients: [{ role: "merchant", merchantId: order.merchantId }],
        }),
      );
      recordAudit("order.escalate", `Escalated at ${order.status}`, action.note);
      break;
    }

    case "cancel": {
      const from = order.status;
      const hadRider = from === "assigned";
      move("cancelled", "Order cancelled");
      if (hadRider) releaseAssignedRider(false);
      order = { ...order, offer: undefined };
      recordAudit("order.cancel", `${from} → cancelled`);
      break;
    }
  }

  order = { ...order, version: currentVersion + 1, updatedAt: nowIso };
  return { order, riders: [...riderWrites.values()], events, notifications, audit };
}
