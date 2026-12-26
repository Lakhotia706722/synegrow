import { describe, it, expect } from "vitest";
import {
  createNotification,
  onOrderStatusChange,
  getNotifications,
  markAsRead,
} from "@/features/notifications/service";
import { type Order, type Notification } from "@/lib/types";

function makeOrder(status: "confirmed" | "assigned" | "pickedUp" | "delivered" | "failed"): Order {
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

describe("createNotification", () => {
  it("creates a notification with generated id and timestamp", () => {
    const notif = createNotification({
      type: "order_created",
      title: "Test",
      body: "Test body",
    });
    expect(notif.id).toMatch(/^NTF-/);
    expect(notif.type).toBe("order_created");
    expect(notif.createdAt).toBeTruthy();
    expect(notif.readAt).toBeUndefined();
  });
});

describe("onOrderStatusChange", () => {
  it("generates notification for confirmed status", () => {
    const order = makeOrder("confirmed");
    const notif = onOrderStatusChange(order, "created", "confirmed");
    expect(notif).not.toBeNull();
    expect(notif!.type).toBe("order_created");
    expect(notif!.title).toContain("SYN0000000001");
  });

  it("generates notification for delivered status", () => {
    const order = makeOrder("delivered");
    const notif = onOrderStatusChange(order, "outForDelivery", "delivered");
    expect(notif).not.toBeNull();
    expect(notif!.type).toBe("order_delivered");
  });

  it("returns null for statuses without mapping", () => {
    const order = makeOrder("confirmed");
    const notif = onOrderStatusChange(order, "pickedUp", "inTransit");
    expect(notif).toBeNull();
  });
});

describe("getNotifications", () => {
  const now = Date.now();
  const notifications: Notification[] = [
    { id: "N1", type: "order_created", title: "A", body: "a", createdAt: new Date(now - 3000).toISOString() },
    { id: "N2", type: "order_delivered", title: "B", body: "b", createdAt: new Date(now - 2000).toISOString(), readAt: new Date(now).toISOString() },
    { id: "N3", type: "order_assigned", title: "C", body: "c", createdAt: new Date(now - 1000).toISOString() },
  ];

  it("returns sorted by newest first", () => {
    const result = getNotifications(notifications);
    expect(result[0]!.id).toBe("N3");
    expect(result[2]!.id).toBe("N1");
  });

  it("filters unread only", () => {
    const result = getNotifications(notifications, { unreadOnly: true });
    expect(result).toHaveLength(2);
    expect(result.every((n) => !n.readAt)).toBe(true);
  });

  it("respects limit and offset", () => {
    const result = getNotifications(notifications, { limit: 1, offset: 1 });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("N2");
  });
});

describe("markAsRead", () => {
  it("sets readAt timestamp", () => {
    const notif: Notification = {
      id: "N1",
      type: "order_created",
      title: "Test",
      body: "body",
      createdAt: new Date().toISOString(),
    };
    const read = markAsRead(notif);
    expect(read.readAt).toBeTruthy();
    expect(notif.readAt).toBeUndefined(); // immutable
  });
});
