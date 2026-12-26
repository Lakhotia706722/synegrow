import { type Order, type OrderStatus, type TrackingEvent } from "@/lib/types";
import { newId } from "@/lib/mock/id";

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  created: ["confirmed", "cancelled"],
  confirmed: ["assigned", "cancelled"],
  assigned: ["pickedUp", "cancelled"],
  pickedUp: ["inTransit"],
  inTransit: ["outForDelivery"],
  outForDelivery: ["delivered", "failed"],
  failed: ["rto", "outForDelivery"],
  delivered: [],
  cancelled: [],
  rto: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    public from: OrderStatus,
    public to: OrderStatus,
  ) {
    super(`Invalid transition: ${from} → ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function getNextStatuses(current: OrderStatus): readonly OrderStatus[] {
  return TRANSITIONS[current];
}

export function isTerminal(status: OrderStatus): boolean {
  return TRANSITIONS[status].length === 0;
}

export function transition(
  order: Order,
  to: OrderStatus,
  actor?: string,
  description?: string,
): { order: Order; event: TrackingEvent } {
  if (!canTransition(order.status, to)) {
    throw new InvalidTransitionError(order.status, to);
  }

  const now = new Date().toISOString();
  // Random, not a counter: a counter restarts on reload and would overwrite stored events.
  const eventId = newId("TRK");

  const event: TrackingEvent = {
    id: eventId,
    orderId: order.id,
    status: to,
    timestamp: now,
    description: description ?? `Status changed to ${to}`,
    actor,
  };

  const updatedOrder: Order = {
    ...order,
    status: to,
    timeline: [...order.timeline, eventId],
    updatedAt: now,
  };

  return { order: updatedOrder, event };
}
