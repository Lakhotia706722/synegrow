import { describe, it, expect } from "vitest";
import {
  canTransition,
  getNextStatuses,
  isTerminal,
  transition,
  InvalidTransitionError,
} from "@/features/orders/state-machine";
import { type Order, type OrderStatus } from "@/lib/types";

function makeOrder(status: OrderStatus): Order {
  return {
    id: "ORD-TEST",
    awb: "SYN0000000001",
    merchantId: "MER-TEST",
    serviceType: "instant",
    status,
    pickupAddress: { line1: "A", city: "Mumbai", state: "MH", pinCode: "400001", lat: 19, lng: 72 },
    deliveryAddress: { line1: "B", city: "Mumbai", state: "MH", pinCode: "400002", lat: 19, lng: 72 },
    items: [{ name: "X", sku: "S", quantity: 1, valuePaise: 100 }],
    weightGrams: 500,
    pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 0 },
    timeline: [],
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  };
}

describe("canTransition", () => {
  const validPairs: [OrderStatus, OrderStatus][] = [
    ["created", "confirmed"],
    ["created", "cancelled"],
    ["confirmed", "assigned"],
    ["confirmed", "cancelled"],
    ["assigned", "pickedUp"],
    ["assigned", "cancelled"],
    ["pickedUp", "inTransit"],
    ["inTransit", "outForDelivery"],
    ["outForDelivery", "delivered"],
    ["outForDelivery", "failed"],
    ["failed", "rto"],
    ["failed", "outForDelivery"],
  ];

  for (const [from, to] of validPairs) {
    it(`allows ${from} → ${to}`, () => {
      expect(canTransition(from, to)).toBe(true);
    });
  }

  const invalidPairs: [OrderStatus, OrderStatus][] = [
    ["created", "delivered"],
    ["delivered", "cancelled"],
    ["cancelled", "confirmed"],
    ["rto", "delivered"],
    ["pickedUp", "cancelled"],
  ];

  for (const [from, to] of invalidPairs) {
    it(`blocks ${from} → ${to}`, () => {
      expect(canTransition(from, to)).toBe(false);
    });
  }
});

describe("getNextStatuses", () => {
  it("returns valid next states for created", () => {
    expect(getNextStatuses("created")).toEqual(["confirmed", "cancelled"]);
  });

  it("returns empty for terminal states", () => {
    expect(getNextStatuses("delivered")).toEqual([]);
    expect(getNextStatuses("cancelled")).toEqual([]);
    expect(getNextStatuses("rto")).toEqual([]);
  });
});

describe("isTerminal", () => {
  it("identifies terminal states", () => {
    expect(isTerminal("delivered")).toBe(true);
    expect(isTerminal("cancelled")).toBe(true);
    expect(isTerminal("rto")).toBe(true);
  });

  it("identifies non-terminal states", () => {
    expect(isTerminal("created")).toBe(false);
    expect(isTerminal("inTransit")).toBe(false);
  });
});

describe("transition", () => {
  it("updates order status and creates tracking event", () => {
    const order = makeOrder("created");
    const result = transition(order, "confirmed", "system");
    expect(result.order.status).toBe("confirmed");
    expect(result.event.orderId).toBe("ORD-TEST");
    expect(result.event.status).toBe("confirmed");
    expect(result.order.timeline).toHaveLength(1);
  });

  it("throws InvalidTransitionError for invalid transitions", () => {
    const order = makeOrder("delivered");
    expect(() => transition(order, "cancelled")).toThrow(InvalidTransitionError);
  });
});
