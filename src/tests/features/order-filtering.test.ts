import { describe, it, expect } from "vitest";
import { type Order } from "@/lib/types";

const makeOrder = (overrides: Partial<Order>): Order => ({
  id: "ORD-000001",
  awb: "SYN1234567890",
  merchantId: "MER-0001",
  serviceType: "sameDay",
  status: "created",
  pickupAddress: {
    line1: "123 MG Road",
    city: "Mumbai",
    state: "Maharashtra",
    pinCode: "400001",
    lat: 19.076,
    lng: 72.877,
  },
  deliveryAddress: {
    line1: "456 Park St",
    city: "Delhi",
    state: "Delhi",
    pinCode: "110001",
    lat: 28.613,
    lng: 77.209,
  },
  items: [{ name: "Item", sku: "SKU-001", quantity: 1, valuePaise: 10000 }],
  weightGrams: 500,
  pricing: {
    basePaise: 5000,
    distancePaise: 3000,
    weightSurchargePaise: 0,
    codFeePaise: 0,
    surgePaise: 0,
    taxPaise: 1440,
    totalPaise: 9440,
  },
  timeline: [],
  createdAt: "2026-12-20T10:00:00Z",
  updatedAt: "2026-12-20T10:00:00Z",
  ...overrides,
});

function filterOrders(
  orders: Order[],
  filters: {
    status?: string;
    merchantId?: string;
    serviceType?: string;
    search?: string;
    dateFrom?: string;
    dateTo?: string;
  },
): Order[] {
  let filtered = orders;
  if (filters.status) filtered = filtered.filter((o) => o.status === filters.status);
  if (filters.merchantId) filtered = filtered.filter((o) => o.merchantId === filters.merchantId);
  if (filters.serviceType) filtered = filtered.filter((o) => o.serviceType === filters.serviceType);
  if (filters.search) {
    const q = filters.search.toLowerCase();
    filtered = filtered.filter(
      (o) =>
        o.id.toLowerCase().includes(q) ||
        o.awb.toLowerCase().includes(q) ||
        o.deliveryAddress.city.toLowerCase().includes(q),
    );
  }
  if (filters.dateFrom) {
    const from = new Date(filters.dateFrom).getTime();
    filtered = filtered.filter((o) => new Date(o.createdAt).getTime() >= from);
  }
  if (filters.dateTo) {
    const to = new Date(filters.dateTo).getTime() + 86_400_000;
    filtered = filtered.filter((o) => new Date(o.createdAt).getTime() < to);
  }
  return filtered;
}

function sortOrders(
  orders: Order[],
  sortBy: string,
  sortOrder: "asc" | "desc",
): Order[] {
  return [...orders].sort((a, b) => {
    let aVal: string | number;
    let bVal: string | number;
    switch (sortBy) {
      case "amount":
        aVal = a.pricing.totalPaise;
        bVal = b.pricing.totalPaise;
        break;
      case "id":
        aVal = a.id;
        bVal = b.id;
        break;
      default:
        aVal = new Date(a.createdAt).getTime();
        bVal = new Date(b.createdAt).getTime();
    }
    if (aVal < bVal) return sortOrder === "asc" ? -1 : 1;
    if (aVal > bVal) return sortOrder === "asc" ? 1 : -1;
    return 0;
  });
}

describe("Order filtering (MSW handler logic)", () => {
  const orders = [
    makeOrder({ id: "ORD-000001", merchantId: "MER-0001", status: "created", serviceType: "instant", createdAt: "2026-12-20T10:00:00Z" }),
    makeOrder({ id: "ORD-000002", merchantId: "MER-0002", status: "delivered", serviceType: "sameDay", createdAt: "2026-12-21T10:00:00Z" }),
    makeOrder({ id: "ORD-000003", merchantId: "MER-0001", status: "inTransit", serviceType: "nextDay", deliveryAddress: { line1: "X", city: "Mumbai", state: "MH", pinCode: "400001", lat: 0, lng: 0 }, createdAt: "2026-12-22T10:00:00Z" }),
    makeOrder({ id: "ORD-000004", merchantId: "MER-0001", status: "cancelled", serviceType: "sameDay", awb: "SYNSPECIAL123", createdAt: "2026-12-23T10:00:00Z" }),
  ];

  it("filters by merchantId", () => {
    const result = filterOrders(orders, { merchantId: "MER-0001" });
    expect(result).toHaveLength(3);
    expect(result.every((o) => o.merchantId === "MER-0001")).toBe(true);
  });

  it("filters by status", () => {
    const result = filterOrders(orders, { status: "delivered" });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("ORD-000002");
  });

  it("filters by serviceType", () => {
    const result = filterOrders(orders, { serviceType: "sameDay" });
    expect(result).toHaveLength(2);
  });

  it("searches by order ID", () => {
    const result = filterOrders(orders, { search: "ORD-000003" });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("ORD-000003");
  });

  it("searches by AWB", () => {
    const result = filterOrders(orders, { search: "SYNSPECIAL" });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("ORD-000004");
  });

  it("searches by delivery city", () => {
    const result = filterOrders(orders, { search: "Mumbai" });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("ORD-000003");
  });

  it("filters by date range", () => {
    const result = filterOrders(orders, { dateFrom: "2026-12-21", dateTo: "2026-12-22" });
    expect(result).toHaveLength(2);
    expect(result.map((o) => o.id).sort()).toEqual(["ORD-000002", "ORD-000003"]);
  });

  it("combines multiple filters", () => {
    const result = filterOrders(orders, { merchantId: "MER-0001", status: "created" });
    expect(result).toHaveLength(1);
    expect(result[0]!.id).toBe("ORD-000001");
  });

  it("returns all when no filters given", () => {
    const result = filterOrders(orders, {});
    expect(result).toHaveLength(4);
  });
});

describe("Order sorting (MSW handler logic)", () => {
  const orders = [
    makeOrder({ id: "ORD-000001", createdAt: "2026-12-20T10:00:00Z", pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 5000 } }),
    makeOrder({ id: "ORD-000003", createdAt: "2026-12-22T10:00:00Z", pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 15000 } }),
    makeOrder({ id: "ORD-000002", createdAt: "2026-12-21T10:00:00Z", pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 10000 } }),
  ];

  it("sorts by createdAt descending (default)", () => {
    const sorted = sortOrders(orders, "createdAt", "desc");
    expect(sorted.map((o) => o.id)).toEqual(["ORD-000003", "ORD-000002", "ORD-000001"]);
  });

  it("sorts by createdAt ascending", () => {
    const sorted = sortOrders(orders, "createdAt", "asc");
    expect(sorted.map((o) => o.id)).toEqual(["ORD-000001", "ORD-000002", "ORD-000003"]);
  });

  it("sorts by amount ascending", () => {
    const sorted = sortOrders(orders, "amount", "asc");
    expect(sorted.map((o) => o.id)).toEqual(["ORD-000001", "ORD-000002", "ORD-000003"]);
  });

  it("sorts by amount descending", () => {
    const sorted = sortOrders(orders, "amount", "desc");
    expect(sorted.map((o) => o.id)).toEqual(["ORD-000003", "ORD-000002", "ORD-000001"]);
  });

  it("sorts by id ascending", () => {
    const sorted = sortOrders(orders, "id", "asc");
    expect(sorted.map((o) => o.id)).toEqual(["ORD-000001", "ORD-000002", "ORD-000003"]);
  });
});
