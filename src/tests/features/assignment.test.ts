import { describe, it, expect } from "vitest";
import { findNearestAvailableRider, assignRider, releaseRider } from "@/features/riders/assignment";
import { type Rider, type Order } from "@/lib/types";

function makeRider(id: string, status: "available" | "busy" | "offline", lat: number, lng: number): Rider {
  return {
    id,
    name: `Rider ${id}`,
    phone: "+919000000001",
    vehicleType: "bike",
    hubId: "HUB-001",
    status,
    currentLocation: { lat, lng },
    rating: 4.5,
    deliveriesToday: 3,
    earningsToday: 150000,
  };
}

function makeOrder(): Order {
  return {
    id: "ORD-TEST",
    awb: "SYN0000000001",
    merchantId: "MER-TEST",
    serviceType: "instant",
    status: "confirmed",
    pickupAddress: { line1: "A", city: "Mumbai", state: "MH", pinCode: "400001", lat: 19.076, lng: 72.877 },
    deliveryAddress: { line1: "B", city: "Mumbai", state: "MH", pinCode: "400002", lat: 19.08, lng: 72.88 },
    items: [{ name: "X", sku: "S", quantity: 1, valuePaise: 100 }],
    weightGrams: 500,
    pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 0 },
    timeline: [],
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-01T00:00:00Z",
  };
}

describe("findNearestAvailableRider", () => {
  it("finds the closest available rider", () => {
    const riders = [
      makeRider("R1", "available", 19.10, 72.90),  // farther
      makeRider("R2", "available", 19.077, 72.878), // nearest
      makeRider("R3", "busy", 19.076, 72.877),      // closest but busy
    ];
    const result = findNearestAvailableRider(riders, "HUB-001", { lat: 19.076, lng: 72.877 });
    expect(result?.id).toBe("R2");
  });

  it("returns null when no riders are available", () => {
    const riders = [
      makeRider("R1", "busy", 19.077, 72.878),
      makeRider("R2", "offline", 19.078, 72.879),
    ];
    const result = findNearestAvailableRider(riders, "HUB-001", { lat: 19.076, lng: 72.877 });
    expect(result).toBeNull();
  });

  it("filters by hubId", () => {
    const riders = [
      makeRider("R1", "available", 19.077, 72.878),
    ];
    riders[0]!.hubId = "HUB-OTHER";
    const result = findNearestAvailableRider(riders, "HUB-001", { lat: 19.076, lng: 72.877 });
    expect(result).toBeNull();
  });
});

describe("assignRider", () => {
  it("assigns rider and transitions order to assigned", () => {
    const order = makeOrder();
    const rider = makeRider("R1", "available", 19.077, 72.878);
    const result = assignRider(order, rider);

    expect(result.order.status).toBe("assigned");
    expect(result.order.riderId).toBe("R1");
    expect(result.rider.status).toBe("busy");
  });

  it("throws when rider is not available", () => {
    const order = makeOrder();
    const rider = makeRider("R1", "busy", 19.077, 72.878);
    expect(() => assignRider(order, rider)).toThrow("not available");
  });
});

describe("releaseRider", () => {
  it("makes rider available and increments deliveries", () => {
    const rider = makeRider("R1", "busy", 19.077, 72.878);
    const released = releaseRider(rider);
    expect(released.status).toBe("available");
    expect(released.deliveriesToday).toBe(4);
  });
});
