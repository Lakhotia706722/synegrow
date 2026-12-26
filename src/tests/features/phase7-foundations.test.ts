import { describe, it, expect, vi } from "vitest";
import { type Order, type TrackingEvent, type Notification } from "@/lib/types";
import { newAwb, newId, newOtp, newTrackingToken } from "@/lib/mock/id";
import { needsBackfill, withNotificationDefaults, withOrderDefaults, promisedByFor, type OrderSecrets } from "@/features/orders/order-defaults";
import { maskPhone, toMerchantOrderView, toRiderSummary, toRiderTaskView } from "@/features/orders/visibility";
import { isVisibleTo, onOrderStatusChange } from "@/features/notifications/service";
import { seedCustomerFor, UNRECORDED_CUSTOMER } from "@/lib/mock/seed/customers";
import { buildDemoRiderDay, dayKey } from "@/lib/mock/seed/demo-rider";
import { generateSeedData } from "@/lib/mock/seed";
import { autoMapColumns, generateSampleCSV, mapRowsToOrders, parseCSV, validateRows } from "@/features/orders/csv-parser";
import { normalizeIndianPhone } from "@/lib/validations/order";
import { checkServiceability } from "@/features/orders/serviceability";
import { orderActionSchema } from "@/lib/validations/order-action";
import { merchantProfileUpdateSchema } from "@/lib/validations/merchant";
import { at, makeOrder, makeRider } from "../fixtures/analytics-orders";

const FIXED: OrderSecrets = { trackingToken: () => "t".repeat(32), otp: () => "4321" };

describe("runtime identifiers", () => {
  it("are unique across many draws and well-formed", () => {
    const ids = new Set(Array.from({ length: 20_000 }, () => newId("ORD")));
    expect(ids.size).toBe(20_000);
    for (const id of [...ids].slice(0, 50)) expect(id).toMatch(/^ORD-[0-9A-Z]{10}$/);
    expect(newAwb()).toMatch(/^SYN\d{10}$/);
    expect(newOtp()).toMatch(/^\d{4}$/);
  });

  it("make 128-bit tracking tokens", () => {
    const tokens = new Set(Array.from({ length: 5_000 }, () => newTrackingToken()));
    expect(tokens.size).toBe(5_000);
    for (const t of [...tokens].slice(0, 50)) expect(t).toMatch(/^[0-9a-f]{32}$/);
  });

  it("don't repeat after a reload (fresh module instance)", async () => {
    const first = Array.from({ length: 500 }, () => newId("NTF"));
    vi.resetModules();
    const reloaded = await import("@/lib/mock/id");
    const second = Array.from({ length: 500 }, () => reloaded.newId("NTF"));
    expect(new Set([...first, ...second]).size).toBe(1_000);
  });
});

describe("schema v3 backfill", () => {
  // A record written before schema v3: no deliveredAt (makeOrder now sets one, like v3 data does).
  const legacy = (): Order => ({ ...makeOrder({ status: "delivered", createdAt: at(2026, 6, 1, 10) }), deliveredAt: undefined, otp: "0000" });
  const events = (o: Order): TrackingEvent[] => [
    { id: "E1", orderId: o.id, status: "pickedUp", timestamp: at(2026, 6, 1, 10, 20), description: "Picked up" },
    { id: "E2", orderId: o.id, status: "failed", timestamp: at(2026, 6, 1, 10, 40), description: "Delivery failed - customer unavailable" },
    { id: "E3", orderId: o.id, status: "delivered", timestamp: at(2026, 6, 1, 11, 5), description: "Delivered" },
  ];

  it("flags only pre-v3 orders", () => {
    expect(needsBackfill(legacy())).toBe(true);
    expect(needsBackfill(withOrderDefaults(legacy(), [], () => UNRECORDED_CUSTOMER, FIXED))).toBe(false);
  });

  it("fills missing fields and recovers times and attempts from the tracking history", () => {
    const o = legacy();
    const filled = withOrderDefaults(o, events(o), seedCustomerFor.bind(null, o.id) as () => ReturnType<typeof seedCustomerFor>, FIXED);
    expect(filled).toMatchObject({
      version: 1,
      trackingToken: "t".repeat(32),
      pickupOtp: "4321",
      deliveryOtp: "4321",
      pickedUpAt: at(2026, 6, 1, 10, 20),
      deliveredAt: at(2026, 6, 1, 11, 5),
      promisedBy: promisedByFor(o),
    });
    expect(filled.deliveryAttempts).toEqual([{ attempt: 1, at: at(2026, 6, 1, 10, 40), reason: "customer_unavailable", riderId: undefined }]);
    expect(filled.customer).toEqual(seedCustomerFor(o.id));
  });

  it("keeps every existing value: order data, pricing, status, and fields already set", () => {
    const o = { ...legacy(), customer: { name: "Kept", phone: "+919550000009" }, pickupOtp: "7777" };
    const filled = withOrderDefaults(o, events(o), () => UNRECORDED_CUSTOMER, FIXED);
    for (const key of ["id", "awb", "merchantId", "status", "pricing", "items", "createdAt", "updatedAt", "otp"] as const) {
      expect(filled[key]).toEqual(o[key]);
    }
    expect(filled.customer).toEqual({ name: "Kept", phone: "+919550000009" });
    expect(filled.pickupOtp).toBe("7777");
  });

  it("is idempotent", () => {
    const o = legacy();
    const once = withOrderDefaults(o, events(o), () => UNRECORDED_CUSTOMER, FIXED);
    const twice = withOrderDefaults(once, events(o), () => UNRECORDED_CUSTOMER, { trackingToken: () => "x", otp: () => "9" });
    expect(twice).toEqual(once);
  });

  it("addresses old notifications to the merchant of their order, else to admins", () => {
    const n: Notification = { id: "N1", type: "order_delivered", title: "t", body: "b", entityId: "ORD-1", entityType: "order", createdAt: at(2026, 6, 1) };
    expect(withNotificationDefaults(n, () => "MER-A").recipients).toEqual([{ role: "merchant", merchantId: "MER-A" }]);
    expect(withNotificationDefaults(n, () => undefined).recipients).toEqual([{ role: "admin" }]);
    const already = { ...n, recipients: [{ role: "admin" as const }] };
    expect(withNotificationDefaults(already, () => "MER-A")).toBe(already);
  });
});

describe("what each role is sent", () => {
  const full = (): Order => ({
    ...withOrderDefaults(makeOrder({ status: "outForDelivery", riderId: "RDR-A", codAmountPaise: 49_900 }), [], () => ({ name: "Asha Verma", phone: "+919876543210", email: "asha@example.test" }), FIXED),
    pickupOtp: "1111",
    deliveryOtp: "2222",
    otp: "3333",
  });

  it("never sends the delivery code to a merchant or admin", () => {
    for (const viewer of ["merchant", "admin"] as const) {
      const view = toMerchantOrderView(full(), viewer);
      expect(view.deliveryOtp).toBeUndefined();
      expect(view.otp).toBeUndefined();
      expect(JSON.stringify(view)).not.toContain("2222");
    }
  });

  it("sends the pickup code to the merchant only", () => {
    expect(toMerchantOrderView(full(), "merchant").pickupOtp).toBe("1111");
    expect(toMerchantOrderView(full(), "admin").pickupOtp).toBeUndefined();
  });

  it("gives the assigned rider a job card without prices, codes, token or email", () => {
    const task = toRiderTaskView(full(), "RDR-A", { businessName: "Veda Naturals" })!;
    const text = JSON.stringify(task);
    for (const secret of ["1111", "2222", "3333", "t".repeat(32), "asha@example.test", "pricing", "valuePaise"]) {
      expect(text).not.toContain(secret);
    }
    expect(task.dropoff.customerPhoneMasked).toBe("+91 98•••••210");
    expect(task.codToCollectPaise).toBe(49_900);
    expect(task.stage).toBe("dropoff");
  });

  it("gives another rider nothing", () => {
    expect(toRiderTaskView(full(), "RDR-B", undefined)).toBeNull();
  });

  it("shows a finished job's destination as city and PIN only", () => {
    const task = toRiderTaskView({ ...full(), status: "delivered" }, "RDR-A", undefined)!;
    expect(task.stage).toBe("done");
    expect(task.dropoff.address).toEqual({ city: "Mumbai", state: "Maharashtra", pinCode: "400069" });
  });

  it("shows a live offer to the offered rider, and hides it once expired", () => {
    const now = Date.now();
    const offered: Order = { ...full(), status: "confirmed", riderId: undefined, offer: { riderId: "RDR-B", offeredAt: new Date(now).toISOString(), expiresAt: new Date(now + 30_000).toISOString(), passedBy: [] } };
    expect(toRiderTaskView(offered, "RDR-B", undefined, now)?.stage).toBe("offer");
    expect(toRiderTaskView(offered, "RDR-B", undefined, now + 31_000)).toBeNull();
  });

  it("gives merchants a rider summary without phone, location or earnings", () => {
    const s = toRiderSummary(makeRider("RDR-A"));
    expect(Object.keys(s).sort()).toEqual(["id", "name", "rating", "status", "vehicleType"]);
  });

  it("masks phone numbers it can't parse as unavailable", () => {
    expect(maskPhone("")).toBe("Not available");
    expect(maskPhone("+919876543210")).toBe("+91 98•••••210");
  });
});

describe("notification addressing", () => {
  it("addresses status notifications to the order's merchant only", () => {
    const n = onOrderStatusChange(makeOrder({ merchantId: "MER-A" }), "outForDelivery", "delivered")!;
    expect(isVisibleTo(n, { role: "merchant", merchantId: "MER-A" })).toBe(true);
    expect(isVisibleTo(n, { role: "merchant", merchantId: "MER-B" })).toBe(false);
    expect(isVisibleTo(n, { role: "rider", riderId: "RDR-A" })).toBe(false);
    expect(isVisibleTo(n, { role: "admin" })).toBe(false);
  });

  it("shows unaddressed notifications to nobody", () => {
    const n: Notification = { id: "N", type: "order_created", title: "t", body: "b", createdAt: at(2026, 1, 1) };
    expect(isVisibleTo(n, { role: "admin" })).toBe(false);
  });
});

describe("seed customers and the demo rider's day", () => {
  it("gives every seed order a stable fictional customer without changing the rest of the seed", () => {
    const a = generateSeedData();
    const b = generateSeedData();
    expect(a.orders.map((o) => o.customer)).toEqual(b.orders.map((o) => o.customer));
    for (const o of a.orders) expect(o.customer?.phone).toMatch(/^\+91955\d{7}$/);
    // The main sequence is untouched: IDs and AWBs are still those of seed 42.
    expect(a.orders[0]?.id).toBe(b.orders[0]?.id);
    expect(new Set(a.orders.map((o) => o.id)).size).toBe(a.orders.length);
  });

  it("builds today's jobs relative to the clock, the same each time for the same day", () => {
    const seed = generateSeedData();
    const merchant = seed.merchants.find((m) => m.id === seed.users.find((u) => u.role === "merchant")?.merchantId)!;
    const rider = seed.riders.find((r) => r.id === seed.users.find((u) => u.role === "rider")?.riderId)!;
    const now = new Date(2026, 11, 25, 15, 0);

    const day = buildDemoRiderDay(now, merchant, rider);
    expect(day.orders.map((o) => o.status).sort()).toEqual(["assigned", "delivered", "delivered", "failed", "inTransit", "outForDelivery"].sort());
    for (const o of day.orders) {
      expect(o.id.startsWith(`ORD-DEMO-${dayKey(now)}-`)).toBe(true);
      // Can't collide with runtime IDs (letters/digits only) or AWBs (digits only).
      expect(o.id).not.toMatch(/^ORD-[0-9A-Z]{10}$/);
      expect(o.awb).not.toMatch(/^SYN\d{10}$/);
      expect(o.riderId).toBe(rider.id);
      expect(o.merchantId).toBe(merchant.id);
      expect(new Date(o.updatedAt).getTime()).toBeLessThanOrEqual(now.getTime());
      expect(now.getTime() - new Date(o.createdAt).getTime()).toBeLessThan(24 * 3_600_000);
    }
    expect(day.rider.status).toBe("busy");
    expect(buildDemoRiderDay(new Date(2026, 11, 25, 15, 0), merchant, rider).orders.map((o) => o.id)).toEqual(day.orders.map((o) => o.id));
    expect(buildDemoRiderDay(new Date(2026, 11, 26, 9, 0), merchant, rider).orders[0]?.id).not.toBe(day.orders[0]?.id);
  });
});

describe("customers in booking and CSV import", () => {
  it("normalises the ways people type Indian mobile numbers", () => {
    for (const raw of ["9876543210", "098765 43210", "+91 98765-43210", "919876543210", "(98765) 43210"]) {
      expect(normalizeIndianPhone(raw)).toBe("+919876543210");
    }
    expect(normalizeIndianPhone("12345")).toBe("12345");
  });

  it("maps customer columns and validates them per row", () => {
    const csv = [
      "customer_name,phone,email,delivery_line1,delivery_pincode,pickup_pincode,item_name",
      '"Asha Verma",98765 43210,asha@example.test,"1 Lane",400069,400069,Soap',
      ',12345,,"2 Lane",400069,400069,Soap',
    ].join("\n");
    const { headers, rows } = parseCSV(csv);
    const mapping = autoMapColumns(headers);
    expect(Object.values(mapping)).toEqual(expect.arrayContaining(["customerName", "customerPhone", "customerEmail"]));

    const orders = mapRowsToOrders(rows, mapping, "MER-A");
    expect(orders[0]?.customer).toEqual({ name: "Asha Verma", phone: "+919876543210", email: "asha@example.test" });

    const result = validateRows(orders);
    expect(result.valid).toHaveLength(1);
    const row2 = result.errors.filter((e) => e.row === 2).map((e) => e.field);
    expect(row2).toEqual(expect.arrayContaining(["customer.name", "customer.phone"]));
  });

  it("ships a sample CSV that imports cleanly at any hour", () => {
    const { headers, rows } = parseCSV(generateSampleCSV());
    const result = validateRows(mapRowsToOrders(rows, autoMapColumns(headers), "MER-A"));
    expect(result.errors).toEqual([]);
    expect(result.valid).toHaveLength(2);
    // Phase 5's template used PINs outside the network, so the API refused every row.
    for (const hour of [9, 15, 22]) {
      for (const o of result.valid) {
        expect(checkServiceability(o.pickupAddress.pinCode, o.deliveryAddress.pinCode, o.serviceType, hour).serviceable).toBe(true);
      }
    }
  });
});

describe("request validation", () => {
  it("requires a reason note when a failure is 'other'", () => {
    expect(orderActionSchema.safeParse({ type: "fail", expectedVersion: 1, reason: "other" }).success).toBe(false);
    expect(orderActionSchema.safeParse({ type: "fail", expectedVersion: 1, reason: "other", note: "Dog at gate" }).success).toBe(true);
    expect(orderActionSchema.safeParse({ type: "fail", expectedVersion: 1, reason: "address_issue" }).success).toBe(true);
  });

  it("requires an expected version on every action", () => {
    expect(orderActionSchema.safeParse({ type: "confirm" }).success).toBe(false);
  });

  it("rejects merchant profile changes to platform-controlled fields", () => {
    expect(merchantProfileUpdateSchema.safeParse({ status: "active" }).success).toBe(false);
    expect(merchantProfileUpdateSchema.safeParse({ plan: "enterprise" }).success).toBe(false);
    expect(merchantProfileUpdateSchema.safeParse({ businessName: "Veda", phone: "98765 43210" })).toMatchObject({
      success: true,
      data: { businessName: "Veda", phone: "+919876543210" },
    });
  });
});
