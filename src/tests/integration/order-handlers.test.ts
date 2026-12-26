import { describe, it, expect, vi, beforeEach } from "vitest";
import { getResponse } from "msw";
import { type Order, type Rider, type User, type Merchant, type PaginatedResponse, type RiderTaskView, OFFER_TTL_MS } from "@/lib/types";
import { generateToken } from "@/features/auth/service";
import { at, makeOrder, makeRider } from "../fixtures/analytics-orders";

/**
 * In-memory stand-in for src/lib/mock/db. `runTransaction` runs one transaction
 * at a time (as IndexedDB does for overlapping readwrite transactions) and
 * applies writes only if the callback succeeds. Real IndexedDB behaviour is
 * checked separately in the browser.
 */
type Row = object;
type Stores = Record<string, Map<string, Row>>;
const db: { stores: Stores; queue: Promise<unknown> } = { stores: {}, queue: Promise.resolve() };
const table = (name: string) => (db.stores[name] ??= new Map());

vi.mock("@/lib/mock/db", () => ({
  getAll: vi.fn(async (name: string) => structuredClone([...table(name).values()])),
  getById: vi.fn(async (name: string, id: string) => structuredClone(table(name).get(id))),
  put: vi.fn(async (name: string, item: { id: string }) => void table(name).set(item.id, structuredClone(item))),
  runTransaction: vi.fn((names: string[], fn: (tx: unknown) => Promise<unknown>) => {
    const run = async () => {
      const writes: [string, { id: string }][] = [];
      const tx = {
        get: async (name: string, id: string) => structuredClone(table(name).get(id)),
        getAll: async (name: string) => structuredClone([...table(name).values()]),
        put: (name: string, item: { id: string }) => {
          if (!names.includes(name)) throw new Error(`store ${name} not in transaction`);
          writes.push([name, structuredClone(item)]);
        },
      };
      const result = await fn(tx);
      for (const [name, item] of writes) table(name).set(item.id, item);
      return result;
    };
    const next = db.queue.then(run, run);
    db.queue = next.catch(() => undefined);
    return next;
  }),
}));

const { orderHandlers } = await import("@/lib/mock/handlers/orders");
const { riderHandlers } = await import("@/lib/mock/handlers/riders");
const { merchantHandlers } = await import("@/lib/mock/handlers/merchants");
const { notificationHandlers } = await import("@/lib/mock/handlers/notifications");
const handlers = [...orderHandlers, ...riderHandlers, ...merchantHandlers, ...notificationHandlers];

const user = (id: string, role: User["role"], link: Partial<User> = {}): User => ({
  id, name: id, email: `${id}@example.test`, phone: "+919550000000", role, password: "", createdAt: at(2026, 1, 1), ...link,
});
const MERCHANT_A = user("USR-MA", "merchant", { merchantId: "MER-A" });
const MERCHANT_B = user("USR-MB", "merchant", { merchantId: "MER-B" });
const ADMIN = user("USR-AD", "admin");
const RIDER_1 = user("USR-R1", "rider", { riderId: "RDR-1" });
const RIDER_2 = user("USR-R2", "rider", { riderId: "RDR-2" });

async function call<T>(method: string, path: string, as: User | null, body?: unknown) {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (as) headers["Authorization"] = `Bearer ${generateToken(as)}`;
  const req = new Request(new URL(path, location.origin), { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const res = await getResponse(handlers, req);
  if (!res) throw new Error(`No handler for ${method} ${path}`);
  return { status: res.status, body: (await res.json()) as { success: boolean; data: T; error?: { code: string } } };
}

const merchant = (id: string): Merchant => ({
  id, name: id, businessName: `${id} Ltd`, email: `${id}@example.test`, phone: "+919550000001",
  address: { line1: "1 Rd", city: "Mumbai", state: "Maharashtra", pinCode: "400069", lat: 19.1, lng: 72.8 },
  plan: "growth", status: "active", category: "beauty", createdAt: at(2026, 1, 1),
});

const v3 = (o: Order, extra: Partial<Order> = {}): Order => ({
  ...o, version: 1, pickupOtp: "1111", deliveryOtp: "2222", trackingToken: "a".repeat(32),
  customer: { name: "Asha Verma", phone: "+919876543210" }, deliveryAttempts: [], ...extra,
});

let ORDER_A: Order;
let ORDER_B: Order;

beforeEach(() => {
  db.stores = {};
  db.queue = Promise.resolve();
  for (const u of [MERCHANT_A, MERCHANT_B, ADMIN, RIDER_1, RIDER_2]) table("users").set(u.id, u);
  for (const m of [merchant("MER-A"), merchant("MER-B")]) table("merchants").set(m.id, m);
  for (const r of [makeRider("RDR-1"), makeRider("RDR-2", { currentLocation: { lat: 19.2, lng: 72.9 } })]) table("riders").set(r.id, r);
  ORDER_A = v3(makeOrder({ merchantId: "MER-A", status: "confirmed" }));
  ORDER_B = v3(makeOrder({ merchantId: "MER-B", status: "confirmed" }));
  for (const o of [ORDER_A, ORDER_B]) table("orders").set(o.id, o);
});

const stored = (id: string) => table("orders").get(id) as Order;

describe("authorization", () => {
  it("requires a session", async () => {
    expect((await call("GET", "/api/orders", null)).status).toBe(401);
    expect((await call("POST", `/api/orders/${ORDER_A.id}/actions`, null, { type: "cancel", expectedVersion: 1 })).status).toBe(401);
  });

  it("rejects an expired or forged token", async () => {
    const forged = btoa(JSON.stringify({ userId: "USR-NOPE", role: "admin", exp: Date.now() + 60_000 }));
    const res = await getResponse(handlers, new Request(new URL("/api/orders", location.origin), { headers: { Authorization: `Bearer ${forged}` } }));
    expect(res?.status).toBe(401);
  });

  it("uses the stored role, not the one written in the token", async () => {
    const lying = btoa(JSON.stringify({ userId: MERCHANT_A.id, role: "admin", exp: Date.now() + 60_000 }));
    const res = await getResponse(handlers, new Request(new URL("/api/riders", location.origin), { headers: { Authorization: `Bearer ${lying}` } }));
    expect(res?.status).toBe(403);
  });
});

describe("merchant data isolation", () => {
  it("lists only the caller's orders and refuses another merchant's list", async () => {
    const mine = await call<PaginatedResponse<Order>>("GET", "/api/orders?perPage=50", MERCHANT_A);
    expect(mine.body.data.items.map((o) => o.merchantId)).toEqual(["MER-A"]);
    expect((await call("GET", "/api/orders?merchantId=MER-B", MERCHANT_A)).status).toBe(403);
  });

  it("answers another merchant's order, by ID or AWB, as not found", async () => {
    expect((await call("GET", `/api/orders/${ORDER_B.id}`, MERCHANT_A)).status).toBe(404);
    expect((await call("GET", `/api/orders/${ORDER_B.awb}`, MERCHANT_A)).status).toBe(404);
    expect((await call("GET", `/api/orders/${ORDER_B.id}/tracking`, MERCHANT_A)).status).toBe(404);
    expect((await call("POST", `/api/orders/${ORDER_B.id}/actions`, MERCHANT_A, { type: "cancel", expectedVersion: 1 })).status).toBe(404);
  });

  it("lets an admin see every merchant's orders", async () => {
    const all = await call<PaginatedResponse<Order>>("GET", "/api/orders?perPage=50", ADMIN);
    expect(all.body.data.items.map((o) => o.merchantId).sort()).toEqual(["MER-A", "MER-B"]);
  });

  it("never sends the delivery code over the API", async () => {
    const res = await call<Order>("GET", `/api/orders/${ORDER_A.id}`, MERCHANT_A);
    expect(res.body.data.deliveryOtp).toBeUndefined();
    expect(res.body.data.pickupOtp).toBe("1111");
    expect(JSON.stringify(res.body.data)).not.toContain("2222");
  });

  it("refuses orders created for another merchant", async () => {
    const body = {
      merchantId: "MER-B", serviceType: "sameDay",
      customer: { name: "Asha", phone: "+919876543210" },
      pickupAddress: ORDER_A.pickupAddress, deliveryAddress: ORDER_A.deliveryAddress,
      items: ORDER_A.items, weightGrams: 500,
    };
    expect((await call("POST", "/api/orders", MERCHANT_A, body)).status).toBe(403);
    expect((await call("POST", "/api/orders", RIDER_1, { ...body, merchantId: "MER-A" })).status).toBe(403);
  });

  it("limits merchant profile edits to their own business and safe fields", async () => {
    expect((await call("PATCH", "/api/merchants/MER-B", MERCHANT_A, { businessName: "Mine now" })).status).toBe(404);
    expect((await call("PATCH", "/api/merchants/MER-A", MERCHANT_A, { status: "inactive" })).status).toBe(400);
    const ok = await call<Merchant>("PATCH", "/api/merchants/MER-A", MERCHANT_A, { businessName: "Veda Naturals" });
    expect(ok.body.data).toMatchObject({ businessName: "Veda Naturals", status: "active", plan: "growth" });
    expect((await call("GET", "/api/merchants", MERCHANT_A)).status).toBe(403);
  });
});

describe("riders", () => {
  it("keeps the rider list and full rider records for admins", async () => {
    expect((await call("GET", "/api/riders", MERCHANT_A)).status).toBe(403);
    expect((await call<Rider[]>("GET", "/api/riders", ADMIN)).body.data).toHaveLength(2);
  });

  it("gives a merchant a phone-free summary, only of riders on their orders", async () => {
    expect((await call("GET", "/api/riders/RDR-1", MERCHANT_A)).status).toBe(404);
    table("orders").set(ORDER_A.id, { ...ORDER_A, status: "assigned", riderId: "RDR-1" });
    const res = await call<Record<string, unknown>>("GET", "/api/riders/RDR-1", MERCHANT_A);
    expect(res.status).toBe(200);
    expect(res.body.data).not.toHaveProperty("phone");
    expect(res.body.data).not.toHaveProperty("currentLocation");
  });

  it("lets a rider change only their own availability, and not go offline mid-job", async () => {
    expect((await call("PATCH", "/api/riders/RDR-2/availability", RIDER_1, { status: "offline" })).status).toBe(404);
    expect((await call<Rider>("PATCH", "/api/riders/RDR-1/availability", RIDER_1, { status: "offline" })).body.data.status).toBe("offline");

    table("orders").set(ORDER_A.id, { ...ORDER_A, status: "inTransit", riderId: "RDR-2" });
    const blocked = await call("PATCH", "/api/riders/RDR-2/availability", RIDER_2, { status: "offline" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error?.code).toBe("RIDER_HAS_ACTIVE_TASKS");
  });

  it("audits an admin changing a rider's availability", async () => {
    await call("PATCH", "/api/riders/RDR-1/availability", ADMIN, { status: "offline", reason: "Vehicle in service" });
    const entries = [...table("audit_log").values()];
    expect(entries).toMatchObject([{ action: "rider.availability", entityId: "RDR-1", reason: "Vehicle in service" }]);
  });

  it("shows a rider only their own jobs", async () => {
    table("orders").set(ORDER_A.id, { ...ORDER_A, status: "assigned", riderId: "RDR-1" });
    table("orders").set(ORDER_B.id, { ...ORDER_B, status: "assigned", riderId: "RDR-2" });
    const tasks = await call<RiderTaskView[]>("GET", "/api/rider/tasks", RIDER_1);
    expect(tasks.body.data.map((t) => t.orderId)).toEqual([ORDER_A.id]);
    expect((await call("GET", `/api/rider/tasks/${ORDER_B.id}`, RIDER_1)).status).toBe(404);
    expect((await call("GET", "/api/rider/tasks", MERCHANT_A)).status).toBe(403);
  });
});

describe("atomic lifecycle actions", () => {
  const offerTo = (riderId: string) => {
    const now = Date.now();
    table("orders").set(ORDER_A.id, {
      ...stored(ORDER_A.id),
      offer: { riderId, offeredAt: new Date(now).toISOString(), expiresAt: new Date(now + OFFER_TTL_MS).toISOString(), passedBy: [] },
    });
  };

  it("lets exactly one of two simultaneous acceptances win", async () => {
    offerTo("RDR-1");
    const [a, b] = await Promise.all([
      call("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "accept-offer", expectedVersion: 1 }),
      call("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "accept-offer", expectedVersion: 1 }),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect([a, b].find((r) => r.status === 409)?.body.error?.code).toBe("STALE_VERSION");
    expect(stored(ORDER_A.id)).toMatchObject({ status: "assigned", riderId: "RDR-1", version: 2 });
    expect([...table("tracking_events").values()]).toHaveLength(1);
  });

  it("can't assign the order to a rider after the merchant cancelled it at the same moment", async () => {
    offerTo("RDR-1");
    const [cancel, accept] = await Promise.all([
      call("POST", `/api/orders/${ORDER_A.id}/actions`, MERCHANT_A, { type: "cancel", expectedVersion: 1 }),
      call("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "accept-offer", expectedVersion: 1 }),
    ]);
    expect(cancel.status).toBe(200);
    // Refused either way: stale (409), or, once the offer is withdrawn, no longer the rider's order (404).
    expect([404, 409]).toContain(accept.status);
    expect(stored(ORDER_A.id).status).toBe("cancelled");
    expect((table("riders").get("RDR-1") as Rider).status).toBe("available");
  });

  it("writes nothing when an action fails", async () => {
    const res = await call("POST", `/api/orders/${ORDER_A.id}/actions`, MERCHANT_A, { type: "rto", expectedVersion: 1 });
    expect(res.status).toBe(409);
    expect(stored(ORDER_A.id)).toEqual(ORDER_A);
    expect(table("tracking_events").size).toBe(0);
  });

  it("validates the action body", async () => {
    const res = await call("POST", `/api/orders/${ORDER_A.id}/actions`, MERCHANT_A, { type: "teleport", expectedVersion: 1 });
    expect(res.status).toBe(400);
  });

  it("returns a rider only the new status and version, not the order", async () => {
    table("orders").set(ORDER_A.id, { ...ORDER_A, status: "assigned", riderId: "RDR-1" });
    const res = await call<Record<string, unknown>>("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "pickup", otp: "1111", expectedVersion: 1 });
    expect(res.body.data).toEqual({ id: ORDER_A.id, status: "pickedUp", version: 2 });
  });

  it("addresses status notifications to the merchant and shows them to nobody else", async () => {
    table("orders").set(ORDER_A.id, { ...ORDER_A, status: "created" });
    await call("POST", `/api/orders/${ORDER_A.id}/actions`, MERCHANT_A, { type: "confirm", expectedVersion: 1 });
    expect((await call<unknown[]>("GET", "/api/notifications", MERCHANT_A)).body.data).toHaveLength(1);
    expect((await call<unknown[]>("GET", "/api/notifications", MERCHANT_B)).body.data).toHaveLength(0);
    expect((await call<unknown[]>("GET", "/api/notifications", RIDER_1)).body.data).toHaveLength(0);
  });
});

describe("order creation", () => {
  // Instant within one hub: serviceable at any time of day (same-day has a 1 PM cutoff).
  const body = () => ({
    merchantId: "MER-A", serviceType: "instant",
    customer: { name: "Asha Verma", phone: "+919876543210" },
    pickupAddress: ORDER_A.pickupAddress, deliveryAddress: ORDER_A.deliveryAddress,
    items: ORDER_A.items, weightGrams: 500,
  });

  it("requires a valid customer", async () => {
    const res = await call("POST", "/api/orders", MERCHANT_A, { ...body(), customer: { name: "", phone: "12" } });
    expect(res.status).toBe(400);
  });

  it("creates v3 orders with fresh IDs, secrets and version 1", async () => {
    const res = await call<Order>("POST", "/api/orders", MERCHANT_A, body());
    expect(res.status).toBe(201);
    const created = stored(res.body.data.id);
    expect(created).toMatchObject({ status: "created", version: 1, customer: { name: "Asha Verma" }, deliveryAttempts: [] });
    expect(created.id).toMatch(/^ORD-[0-9A-Z]{10}$/);
    expect(created.awb).toMatch(/^SYN\d{10}$/);
    expect(created.trackingToken).toMatch(/^[0-9a-f]{32}$/);
    expect(created.pickupOtp).toMatch(/^\d{4}$/);
    expect(created.deliveryOtp).toMatch(/^\d{4}$/);
    expect(res.body.data.deliveryOtp).toBeUndefined();
  });

  it("never reuses an ID or AWB after a reload", async () => {
    const first = await Promise.all(Array.from({ length: 25 }, () => call<Order>("POST", "/api/orders", MERCHANT_A, body())));
    vi.resetModules();
    const reloaded = (await import("@/lib/mock/handlers/orders")).orderHandlers;
    const again = await Promise.all(
      Array.from({ length: 25 }, async () => {
        const req = new Request(new URL("/api/orders", location.origin), {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${generateToken(MERCHANT_A)}` },
          body: JSON.stringify(body()),
        });
        return (await (await getResponse(reloaded, req))!.json()) as { data: Order };
      }),
    );
    const all = [...first.map((r) => r.body.data), ...again.map((r) => r.data)];
    expect(new Set(all.map((o) => o.id)).size).toBe(50);
    expect(new Set(all.map((o) => o.awb)).size).toBe(50);
    expect(table("orders").size).toBe(52);
  });
});
