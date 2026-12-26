import { describe, it, expect, vi, beforeEach } from "vitest";
import { getResponse } from "msw";
import {
  type ActivityItem, type AdminOverview, type AdminLiveSnapshot, type AdminRiderRow, type ExceptionItem, type Order, type OrderInsights,
  type Rider, type User, type Merchant, type Notification, type RiderTaskView, OFFER_TTL_MS,
} from "@/lib/types";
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
const { adminHandlers } = await import("@/lib/mock/handlers/admin");
const { sweepExpiredOffers } = await import("@/lib/mock/offer-sweeper");
const { serviceabilityHandlers } = await import("@/lib/mock/handlers/serviceability");
const handlers = [...serviceabilityHandlers, ...adminHandlers, ...orderHandlers, ...riderHandlers, ...merchantHandlers, ...notificationHandlers];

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
const storedRider = (id: string) => table("riders").get(id) as Rider;
const act = (id: string, as: User, body: object) => call<Order>("POST", `/api/orders/${id}/actions`, as, { expectedVersion: stored(id).version, ...body });

const ADMIN_ROUTES = ["overview", "live", "exceptions", "activity", "riders", "merchants", "hubs"];

describe("admin endpoints", () => {
  it.each(ADMIN_ROUTES)("/api/admin/%s needs a session and the admin role", async (route) => {
    expect((await call("GET", `/api/admin/${route}`, null)).status).toBe(401);
    expect((await call("GET", `/api/admin/${route}`, MERCHANT_A)).status).toBe(403);
    expect((await call("GET", `/api/admin/${route}`, RIDER_1)).status).toBe(403);
    expect((await call("GET", `/api/admin/${route}`, ADMIN)).status).toBe(200);
  });

  it("counts the whole platform in the overview", async () => {
    const res = await call<AdminOverview>("GET", "/api/admin/overview", ADMIN);
    expect(res.body.data.kpis.totalOrders).toBe(2);
    expect(res.body.data.merchants.total).toBe(2);
    expect(res.body.data.riders.available).toBe(2);
  });

  it("shows riders without their phone number in full", async () => {
    const res = await call<AdminRiderRow[]>("GET", "/api/admin/riders", ADMIN);
    expect(res.body.data).toHaveLength(2);
    const full = (table("riders").get("RDR-1") as Rider).phone;
    expect(JSON.stringify(res.body.data)).not.toContain(full);
  });

  it("puts live riders and open pickups on the live map", async () => {
    const res = await call<AdminLiveSnapshot>("GET", "/api/admin/live", ADMIN);
    expect(res.body.data.riders.map((r) => r.id).sort()).toEqual(["RDR-1", "RDR-2"]);
    expect(res.body.data.orders.map((o) => o.orderId).sort()).toEqual([ORDER_A.id, ORDER_B.id].sort());
  });
});

describe("hub directory", () => {
  it("is readable by any signed-in role, not by the public", async () => {
    table("hubs").set("HUB-MUM01", { id: "HUB-MUM01", name: "Andheri Hub", city: "Mumbai", address: "Andheri", lat: 19.1, lng: 72.8, capacity: 8, pincodes: ["400069"] });
    expect((await call("GET", "/api/hubs", null)).status).toBe(401);
    for (const u of [MERCHANT_A, RIDER_1, ADMIN]) {
      const res = await call<{ name: string }[]>("GET", "/api/hubs", u);
      expect(res.status).toBe(200);
      expect(res.body.data.map((h) => h.name)).toEqual(["Andheri Hub"]);
    }
  });
});

describe("activity history", () => {
  it("records offers, answers, rider steps and admin flags, with no codes or phone numbers", async () => {
    expect((await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" })).status).toBe(200);
    expect((await act(ORDER_A.id, RIDER_1, { type: "accept-offer" })).status).toBe(200);
    expect((await act(ORDER_A.id, RIDER_1, { type: "pickup", otp: "1111" })).status).toBe(200);
    expect((await act(ORDER_A.id, ADMIN, { type: "escalate", note: "Customer asked for an evening slot" })).status).toBe(200);

    const res = await call<ActivityItem[]>("GET", `/api/admin/activity?entityId=${ORDER_A.id}`, ADMIN);
    const actions = res.body.data.map((i) => i.action);
    expect(actions).toEqual(expect.arrayContaining(["order.offer", "offer.accept", "order.escalate", "status.pickedUp"]));
    const text = JSON.stringify(res.body.data);
    for (const secret of ["1111", "2222", "+919876543210", "9876543210"]) expect(text).not.toContain(secret);
  });
});

describe("order insights", () => {
  it("is scoped to the merchant's own orders", async () => {
    expect((await call("GET", `/api/orders/${ORDER_B.id}/insights`, MERCHANT_A)).status).toBe(404);
    expect((await call("GET", `/api/orders/${ORDER_A.id}/insights`, RIDER_1)).status).toBe(403);
    expect((await call("GET", `/api/orders/${ORDER_A.id}/insights`, null)).status).toBe(401);
  });

  it("never carries the delivery code, and names the offered rider only to admins", async () => {
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    const asMerchant = await call<OrderInsights>("GET", `/api/orders/${ORDER_A.id}/insights`, MERCHANT_A);
    expect(asMerchant.body.data.offer?.state).toBe("pending");
    expect(asMerchant.body.data.offer?.riderName).toBeUndefined();
    expect(JSON.stringify(asMerchant.body.data)).not.toContain("2222");
    const asAdmin = await call<OrderInsights>("GET", `/api/orders/${ORDER_A.id}/insights`, ADMIN);
    expect(asAdmin.body.data.offer?.riderId).toBe("RDR-1");
    // Operations notes are on the merchant and admin timelines.
    expect(asMerchant.body.data.timeline.some((e) => e.kind === "note")).toBe(true);
  });

  it("shows the rider's position only while the job is under way", async () => {
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    await act(ORDER_A.id, RIDER_1, { type: "accept-offer" });
    const before = await call<OrderInsights>("GET", `/api/orders/${ORDER_A.id}/insights`, MERCHANT_A);
    expect(before.body.data.rider?.location).toBeUndefined(); // no fix reported yet
    await call("PATCH", "/api/riders/RDR-1/location", RIDER_1, { location: { lat: 19.11, lng: 72.81 } });
    const during = await call<OrderInsights>("GET", `/api/orders/${ORDER_A.id}/insights`, MERCHANT_A);
    expect(during.body.data.rider?.location).toBeDefined();
    expect(during.body.data.rider?.phone).not.toContain("9550000");
    await act(ORDER_A.id, RIDER_1, { type: "pickup", otp: "1111" });
    await act(ORDER_A.id, RIDER_1, { type: "start-transit" });
    await act(ORDER_A.id, RIDER_1, { type: "out-for-delivery" });
    await act(ORDER_A.id, RIDER_1, { type: "deliver", otp: "2222" });
    const after = await call<OrderInsights>("GET", `/api/orders/${ORDER_A.id}/insights`, MERCHANT_A);
    expect(after.body.data.rider?.location).toBeUndefined();
    expect(after.body.data.sla.state).not.toBe("unknown");
  });
});

describe("rider location reports", () => {
  it("are refused when the rider has no trip, and accepted during one", async () => {
    const body = { location: { lat: 19.11, lng: 72.81 } };
    const idle = await call("PATCH", "/api/riders/RDR-1/location", RIDER_1, body);
    expect(idle.status).toBe(409);
    expect(idle.body.error?.code).toBe("NO_ACTIVE_TRIP");
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    await act(ORDER_A.id, RIDER_1, { type: "accept-offer" });
    expect((await call("PATCH", "/api/riders/RDR-1/location", RIDER_1, body)).status).toBe(200);
    expect(storedRider("RDR-1").currentLocation).toEqual(body.location);
    // Another rider can't report it, and isn't told the rider exists.
    expect((await call("PATCH", "/api/riders/RDR-1/location", RIDER_2, body)).status).toBe(404);
    expect((await call("PATCH", "/api/riders/RDR-1/location", MERCHANT_A, body)).status).toBe(403);
  });
});

describe("rider job view", () => {
  it("records the last failed attempt and the delivery time", async () => {
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    await act(ORDER_A.id, RIDER_1, { type: "accept-offer" });
    await act(ORDER_A.id, RIDER_1, { type: "pickup", otp: "1111" });
    await act(ORDER_A.id, RIDER_1, { type: "start-transit" });
    await act(ORDER_A.id, RIDER_1, { type: "out-for-delivery" });
    await act(ORDER_A.id, RIDER_1, { type: "fail", reason: "customer_unavailable" });
    const failed = await call<RiderTaskView>("GET", `/api/rider/tasks/${ORDER_A.id}`, RIDER_1);
    expect(failed.body.data.lastAttempt).toMatchObject({ reason: "customer_unavailable", byYou: true });
    expect(failed.body.data.attempts).toBe(1);
    expect(JSON.stringify(failed.body.data)).not.toContain("2222");
  });
});

describe("exception queue and escalation", () => {
  it("lists a failed attempt; escalating reaches the merchant, not another merchant", async () => {
    table("orders").set(ORDER_A.id, { ...stored(ORDER_A.id), status: "failed", riderId: "RDR-1", promisedBy: new Date(Date.now() + 5 * 3600_000).toISOString(), deliveryAttempts: [{ attempt: 1, at: new Date().toISOString(), reason: "address_issue" }] });
    const q = await call<ExceptionItem[]>("GET", "/api/admin/exceptions", ADMIN);
    expect(q.body.data.find((i) => i.orderId === ORDER_A.id)?.kind).toBe("failed_attempt");
    await act(ORDER_A.id, ADMIN, { type: "escalate", note: "Address needs a landmark" });
    const mine = await call<Notification[]>("GET", "/api/notifications?limit=50", MERCHANT_A);
    const theirs = await call<Notification[]>("GET", "/api/notifications?limit=50", MERCHANT_B);
    expect(mine.body.data.some((n) => n.type === "order_escalated")).toBe(true);
    expect(theirs.body.data.some((n) => n.type === "order_escalated")).toBe(false);
    const q2 = await call<ExceptionItem[]>("GET", "/api/admin/exceptions", ADMIN);
    expect(q2.body.data.find((i) => i.orderId === ORDER_A.id)?.escalated).toBe(true);
  });
});

describe("offer timeout sweep", () => {
  const expire = (id: string, riderId: string) => {
    const now = Date.now();
    table("orders").set(id, { ...stored(id), offer: { riderId, offeredAt: new Date(now - OFFER_TTL_MS - 5000).toISOString(), expiresAt: new Date(now - 5000).toISOString(), passedBy: [] } });
  };

  it("passes the job on once, even when two tabs sweep at the same time", async () => {
    table("orders").delete(ORDER_B.id);
    expire(ORDER_A.id, "RDR-1");
    const [a, b] = await Promise.all([sweepExpiredOffers(), sweepExpiredOffers()]);
    expect(a + b).toBe(1);
    expect(stored(ORDER_A.id).offer).toMatchObject({ riderId: "RDR-2", passedBy: ["RDR-1"] });
    expect(stored(ORDER_A.id).version).toBe(2);
    expect([...table("audit_log").values()].filter((x) => (x as { action: string }).action === "offer.expire")).toHaveLength(1);
  });

  it("refuses the late accept after the sweep", async () => {
    expire(ORDER_A.id, "RDR-1");
    await sweepExpiredOffers();
    const late = await act(ORDER_A.id, RIDER_1, { type: "accept-offer" });
    expect(late.status).not.toBe(200);
    expect(late.body.success).toBe(false);
    expect(stored(ORDER_A.id).riderId).toBeUndefined();
  });

  it("lets a double-tapped accept win only once", async () => {
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    const v = stored(ORDER_A.id).version;
    const [r1, r2] = await Promise.all([
      call("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "accept-offer", expectedVersion: v }),
      call("POST", `/api/orders/${ORDER_A.id}/actions`, RIDER_1, { type: "accept-offer", expectedVersion: v }),
    ]);
    expect([r1.status, r2.status].filter((s) => s === 200)).toHaveLength(1);
    expect(stored(ORDER_A.id).riderId).toBe("RDR-1");
    expect([...table("audit_log").values()].filter((x) => (x as { action: string }).action === "offer.accept")).toHaveLength(1);
  });

  it("never lets a rider accept a job offered to someone else", async () => {
    await act(ORDER_A.id, ADMIN, { type: "offer", riderId: "RDR-1" });
    const res = await act(ORDER_A.id, RIDER_2, { type: "accept-offer" });
    expect(res.body.success).toBe(false);
    expect(stored(ORDER_A.id).riderId).toBeUndefined();
  });
});
