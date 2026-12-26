import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { getResponse } from "msw";
import {
  type Merchant,
  type Notification,
  type Order,
  type OtpChallenge,
  type OtpVerifyResult,
  type ProblemReportReceipt,
  type PublicTrackingView,
  type TrackingEvent,
  type User,
} from "@/lib/types";
import { generateToken } from "@/features/auth/service";
import { isVisibleTo } from "@/features/notifications/service";
import { at, makeOrder, makeRider } from "../fixtures/analytics-orders";

/** In-memory stand-in for src/lib/mock/db (same contract as order-handlers.test.ts). */
type Row = object;
const db: { stores: Record<string, Map<string, Row>>; queue: Promise<unknown> } = { stores: {}, queue: Promise.resolve() };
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

const { trackingHandlers } = await import("@/lib/mock/handlers/tracking");
const { riderHandlers } = await import("@/lib/mock/handlers/riders");
const { resetRateLimits } = await import("@/lib/mock/rate-limit");
const { getDemoOutbox, resetCustomerVerification } = await import("@/lib/mock/customer-verification");
const handlers = [...trackingHandlers, ...riderHandlers];

type Body<T> = { success: boolean; data: T; error?: { code: string; message: string } };

async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const req = new Request(new URL(path, location.origin), {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = await getResponse(handlers, req);
  if (!res) throw new Error(`No handler for ${method} ${path}`);
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text) as Body<T> };
}

const PHONE = "+919876543210";
const OTHER_PHONE = "+919812300000";
const TOKEN_OFD = "a".repeat(32);
const TOKEN_ASSIGNED = "b".repeat(32);
const TOKEN_DELIVERED = "c".repeat(32);
const TOKEN_OTHER_CUSTOMER = "d".repeat(32);

const merchant: Merchant = {
  id: "MER-A", name: "Owner A", businessName: "Veda Naturals", email: "a@example.test", phone: "+919550000001",
  address: { line1: "1 Seller Rd", city: "Mumbai", state: "Maharashtra", pinCode: "400069", lat: 19.1, lng: 72.8 },
  plan: "growth", status: "active", category: "beauty", createdAt: at(2026, 1, 1),
};

const RIDER_USER: User = {
  id: "USR-R1", name: "Rider", email: "r@example.test", phone: "+919550000002", role: "rider",
  riderId: "RDR-1", password: "", createdAt: at(2026, 1, 1),
};

function order(token: string, status: Order["status"], extra: Partial<Order> = {}): Order {
  const now = Date.now();
  const base = makeOrder({ merchantId: "MER-A", status, createdAt: new Date(now - 90 * 60_000).toISOString(), riderId: "RDR-1" });
  return {
    ...base,
    awb: `SYN${token.slice(0, 1).toUpperCase().charCodeAt(0)}0000000`.slice(0, 13),
    version: 1,
    trackingToken: token,
    pickupOtp: "1111",
    deliveryOtp: "2222",
    customer: { name: "Asha Verma", phone: PHONE },
    deliveryAttempts: [],
    deliveryAddress: { ...base.deliveryAddress, line1: "Flat 7, Secret Lane", lat: 19.1234, lng: 72.8765 },
    ...extra,
  };
}

let OFD: Order;
let ASSIGNED: Order;
let DELIVERED: Order;
let OTHER: Order;

function event(o: Order, status: Order["status"], minutesAgo: number, description = `Internal note for ${status}`): TrackingEvent {
  return {
    id: `TRK-${o.id}-${status}`,
    orderId: o.id,
    status,
    timestamp: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
    description,
    actor: "RDR-1",
  };
}

beforeEach(() => {
  db.stores = {};
  db.queue = Promise.resolve();
  resetRateLimits();
  resetCustomerVerification();
  table("merchants").set(merchant.id, merchant);
  table("users").set(RIDER_USER.id, RIDER_USER);
  table("riders").set(
    "RDR-1",
    makeRider("RDR-1", {
      name: "Ravi Kumar Sharma",
      phone: "+919000011111",
      currentLocation: { lat: 19.105, lng: 72.85 },
      locationUpdatedAt: new Date().toISOString(),
    }),
  );
  OFD = order(TOKEN_OFD, "outForDelivery", { awb: "SYN1000000001" });
  ASSIGNED = order(TOKEN_ASSIGNED, "assigned", { awb: "SYN1000000002" });
  DELIVERED = order(TOKEN_DELIVERED, "delivered", { awb: "SYN1000000003" });
  OTHER = order(TOKEN_OTHER_CUSTOMER, "inTransit", { awb: "SYN1000000004", customer: { name: "Someone Else", phone: OTHER_PHONE } });
  for (const o of [OFD, ASSIGNED, DELIVERED, OTHER]) table("orders").set(o.id, o);
  for (const e of [event(OFD, "pickedUp", 60), event(OFD, "outForDelivery", 10), event(DELIVERED, "delivered", 30)]) {
    table("tracking_events").set(e.id, e);
  }
});

afterEach(() => vi.restoreAllMocks());

/** Requests a code and reads it from the demo outbox, as the demo UI does. */
async function codeFor(purpose: "lookup" | "delivery_code", phone: string, token?: string) {
  const res = await call<OtpChallenge>("POST", "/api/track/otp", { purpose, phone, ...(token ? { token } : {}) });
  expect(res.status).toBe(200);
  const sms = getDemoOutbox().find((m) => m.id === res.body.data.challengeId);
  return { challenge: res.body.data, code: sms?.code };
}

// ── Search ───────────────────────────────────────────────────────────────────

describe("AWB lookup", () => {
  it("returns the tracking token for a matching AWB and last four digits", async () => {
    const res = await call<{ token: string }>("POST", "/api/track/lookup", { awb: " syn1000000001 ", phoneLast4: "3210" });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ token: TOKEN_OFD });
  });

  it("answers an unknown AWB and a wrong number identically", async () => {
    const unknown = await call("POST", "/api/track/lookup", { awb: "SYN9999999999", phoneLast4: "3210" });
    const wrong = await call("POST", "/api/track/lookup", { awb: "SYN1000000001", phoneLast4: "0000" });
    expect(unknown.status).toBe(404);
    expect(wrong.status).toBe(404);
    expect(unknown.body.error).toEqual(wrong.body.error);
  });

  it("rejects a malformed AWB before looking anything up", async () => {
    const res = await call("POST", "/api/track/lookup", { awb: "<script>", phoneLast4: "12" });
    expect(res.status).toBe(400);
    expect(res.body.error?.code).toBe("VALIDATION_ERROR");
  });

  it("can't be used on an order with no recorded mobile", async () => {
    table("orders").set(OFD.id, { ...OFD, customer: { name: "Not recorded", phone: "" } });
    expect((await call("POST", "/api/track/lookup", { awb: "SYN1000000001", phoneLast4: "" })).status).toBe(400);
  });

  it("limits guesses per AWB", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await call("POST", "/api/track/lookup", { awb: "SYN1000000001", phoneLast4: String(1000 + i) })).status).toBe(404);
    }
    const blocked = await call("POST", "/api/track/lookup", { awb: "SYN1000000001", phoneLast4: "3210" });
    expect(blocked.status).toBe(429);
    expect(blocked.body.error?.code).toBe("RATE_LIMITED");
  });
});

describe("mobile lookup", () => {
  it("lists every shipment for the verified number, newest first, and no one else's", async () => {
    const { challenge, code } = await codeFor("lookup", "98765 43210");
    expect(challenge.maskedPhone).toBe("+91 ••••••3210");
    expect(JSON.stringify(challenge)).not.toContain(code);
    const res = await call<OtpVerifyResult>("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code });
    expect(res.status).toBe(200);
    if (res.body.data.purpose !== "lookup") throw new Error("expected lookup");
    const tokens = res.body.data.shipments.map((s) => s.token).sort();
    expect(tokens).toEqual([TOKEN_OFD, TOKEN_ASSIGNED, TOKEN_DELIVERED].sort());
    expect(res.text).not.toContain(PHONE);
    expect(res.text).not.toContain("Secret Lane");
  });

  it("finds nothing for a number with no shipments, without saying so before verification", async () => {
    const { challenge, code } = await codeFor("lookup", "+919000000000");
    expect(code).toMatch(/^\d{6}$/);
    const res = await call<OtpVerifyResult>("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code });
    expect(res.body.data).toEqual({ purpose: "lookup", shipments: [] });
  });

  it("counts wrong codes, locks after five, and never accepts a used code twice", async () => {
    const { challenge, code } = await codeFor("lookup", PHONE);
    const wrong = code === "000000" ? "111111" : "000000";
    for (let left = 4; left >= 1; left--) {
      const res = await call("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code: wrong });
      expect(res.status).toBe(400);
      expect(res.body.error?.message).toContain(`${left} attempt`);
    }
    const locked = await call("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code: wrong });
    expect(locked.status).toBe(410);
    const afterLock = await call("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code });
    expect(afterLock.status).toBe(410);

    const second = await codeFor("lookup", PHONE);
    expect((await call("POST", "/api/track/otp/verify", { challengeId: second.challenge.challengeId, code: second.code })).status).toBe(200);
    expect((await call("POST", "/api/track/otp/verify", { challengeId: second.challenge.challengeId, code: second.code })).status).toBe(410);
  });

  it("limits codes sent to one number", async () => {
    for (let i = 0; i < 3; i++) expect((await call("POST", "/api/track/otp", { purpose: "lookup", phone: PHONE })).status).toBe(200);
    expect((await call("POST", "/api/track/otp", { purpose: "lookup", phone: PHONE })).status).toBe(429);
  });

  it("rejects a malformed number", async () => {
    expect((await call("POST", "/api/track/otp", { purpose: "lookup", phone: "12345" })).status).toBe(400);
  });
});

// ── Tracking page data ───────────────────────────────────────────────────────

describe("GET /api/track/:token", () => {
  it("returns the public view for a valid token", async () => {
    const res = await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ awb: "SYN1000000001", stage: "out_for_delivery", merchantName: "Veda Naturals", recipientFirstName: "Asha" });
    expect(res.body.data.rider).toEqual({ firstName: "Ravi", vehicleType: expect.any(String) });
  });

  it("answers malformed and unknown tokens identically", async () => {
    const malformed = await call("GET", "/api/track/ORD-T0001");
    const unknown = await call("GET", `/api/track/${"f".repeat(32)}`);
    expect(malformed.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(malformed.body.error).toEqual(unknown.body.error);
  });

  it("does not accept an order ID or AWB in place of the token", async () => {
    expect((await call("GET", `/api/track/${OFD.id}`)).status).toBe(404);
    expect((await call("GET", `/api/track/${OFD.awb}`)).status).toBe(404);
  });

  it("slows down token guessing", async () => {
    for (let i = 0; i < 10; i++) expect((await call("GET", `/api/track/${i.toString(16).repeat(32)}`)).status).toBe(404);
    expect((await call("GET", `/api/track/${TOKEN_OFD}`)).status).toBe(429);
  });

  it("returns 410 once the link has expired", async () => {
    const old = new Date(Date.now() - 40 * 24 * 60 * 60_000).toISOString();
    table("orders").set(DELIVERED.id, { ...DELIVERED, deliveredAt: old, updatedAt: old });
    for (const e of [...table("tracking_events").values()] as TrackingEvent[]) {
      if (e.orderId === DELIVERED.id) table("tracking_events").set(e.id, { ...e, timestamp: old });
    }
    const res = await call("GET", `/api/track/${TOKEN_DELIVERED}`);
    expect(res.status).toBe(410);
    expect(res.body.error?.code).toBe("TRACKING_EXPIRED");
  });
});

describe("public privacy", () => {
  const secrets = (o: Order) => [
    o.id, o.merchantId, "RDR-1", PHONE, "9876543210", "+919000011111", "Secret Lane", "Kumar Sharma",
    "1 Seller Rd", "2222", "1111", "Internal note", "pricing", "totalPaise", "codAmountPaise", "a@example.test",
  ];

  it("never includes contact details, addresses, IDs, payment data, codes or internal notes", async () => {
    for (const o of [OFD, ASSIGNED, DELIVERED]) {
      const res = await call("GET", `/api/track/${o.trackingToken}`);
      for (const secret of secrets(o)) expect(res.text, `${o.status}: ${secret}`).not.toContain(secret);
    }
  });

  it("generalizes the destination and masks the PIN code", async () => {
    const view = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data;
    expect(view.destination.pinCode).toBe("4000XX");
    expect(view.map.destinationArea).toEqual({ lat: 19.12, lng: 72.88 });
  });

  it("shows no rider position before the package is out for delivery, even with a fresh fix", async () => {
    const view = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_ASSIGNED}`)).body.data;
    expect(view.map.rider).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain("19.105");
    // The estimate must not leak it either: it is the same as with no position at all.
    table("riders").set("RDR-1", makeRider("RDR-1", { currentLocation: { lat: 18.5, lng: 73.9 }, locationUpdatedAt: new Date().toISOString() }));
    const moved = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_ASSIGNED}`)).body.data;
    // Same estimate (the two requests are a few ms apart, so the clock moved slightly).
    const { arrivalAt: a, ...rest } = moved.eta;
    const { arrivalAt: b, ...restBefore } = view.eta;
    expect(rest).toEqual(restBefore);
    expect(Math.abs(new Date(a ?? 0).getTime() - new Date(b ?? 0).getTime())).toBeLessThan(1000);
  });

  it("never includes the delivery code, even while out for delivery", async () => {
    const res = await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`);
    expect(res.body.data.deliveryCodeAvailable).toBe(true);
    expect(res.text).not.toContain("2222");
  });
});

// ── Delivery code ────────────────────────────────────────────────────────────

describe("delivery code", () => {
  async function session(phone: string, token = TOKEN_OFD) {
    const { challenge, code } = await codeFor("delivery_code", phone, token);
    const res = await call<OtpVerifyResult>("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code: code ?? "000000" });
    return res;
  }

  it("is refused without a verified session", async () => {
    expect((await call("GET", `/api/track/${TOKEN_OFD}/delivery-code`)).status).toBe(401);
    expect((await call("GET", `/api/track/${TOKEN_OFD}/delivery-code`, undefined, { "X-Tracking-Session": "x".repeat(32) })).status).toBe(401);
  });

  it("is revealed to the customer after they verify their number", async () => {
    const res = await session(PHONE);
    if (res.body.data.purpose !== "delivery_code") throw new Error("expected a session");
    const reveal = await call<{ code: string }>("GET", `/api/track/${TOKEN_OFD}/delivery-code`, undefined, {
      "X-Tracking-Session": res.body.data.session.sessionToken,
    });
    expect(reveal.status).toBe(200);
    expect(reveal.body.data.code).toBe("2222");
  });

  it("never sends a code to a number that isn't the customer's", async () => {
    const { challenge, code } = await codeFor("delivery_code", OTHER_PHONE, TOKEN_OFD);
    expect(challenge.maskedPhone).toBe("+91 ••••••0000");
    expect(code).toBeUndefined();
    const res = await call("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code: "123456" });
    expect(res.status).toBe(400);
  });

  it("only works for the shipment it was issued for", async () => {
    table("orders").set(OTHER.id, { ...OTHER, status: "outForDelivery", customer: { name: "Asha Verma", phone: PHONE } });
    const res = await session(PHONE, TOKEN_OFD);
    if (res.body.data.purpose !== "delivery_code") throw new Error("expected a session");
    const other = await call("GET", `/api/track/${TOKEN_OTHER_CUSTOMER}/delivery-code`, undefined, {
      "X-Tracking-Session": res.body.data.session.sessionToken,
    });
    expect(other.status).toBe(401);
  });

  it("is unavailable before the package is out for delivery", async () => {
    const res = await call("POST", "/api/track/otp", { purpose: "delivery_code", phone: PHONE, token: TOKEN_ASSIGNED });
    expect(res.status).toBe(409);
  });

  it("stops working once the shipment is delivered", async () => {
    const res = await session(PHONE);
    if (res.body.data.purpose !== "delivery_code") throw new Error("expected a session");
    table("orders").set(OFD.id, { ...OFD, status: "delivered" });
    const reveal = await call("GET", `/api/track/${TOKEN_OFD}/delivery-code`, undefined, { "X-Tracking-Session": res.body.data.session.sessionToken });
    expect(reveal.status).toBe(409);
  });

  it("never logs codes or the customer's number", async () => {
    const spies = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const { challenge, code } = await codeFor("delivery_code", PHONE, TOKEN_OFD);
    await call("POST", "/api/track/otp/verify", { challengeId: challenge.challengeId, code });
    const logged = spies.flatMap((s) => s.mock.calls).map((c) => JSON.stringify(c)).join("\n");
    expect(logged).not.toContain(code);
    expect(logged).not.toContain("2222");
    expect(logged).not.toContain("9876543210");
  });
});

// ── Problem reports ──────────────────────────────────────────────────────────

describe("report a problem", () => {
  const notifications = () => [...table("notifications").values()] as Notification[];

  it("notifies the merchant and admins about the right order, and tells the customer only a reference", async () => {
    const res = await call<ProblemReportReceipt>("POST", `/api/track/${TOKEN_OFD}/report`, {
      category: "delivery_delayed",
      description: "Waiting since noon",
      requestId: "req-00000001",
    });
    expect(res.status).toBe(200);
    expect(Object.keys(res.body.data).sort()).toEqual(["duplicate", "receivedAt", "reference"]);
    expect(res.body.data.duplicate).toBe(false);

    const [n] = notifications();
    expect(n).toMatchObject({ type: "customer_report", entityId: OFD.id, report: { reference: res.body.data.reference, category: "delivery_delayed", description: "Waiting since noon" } });
    expect(isVisibleTo(n!, { role: "merchant", merchantId: "MER-A" })).toBe(true);
    expect(isVisibleTo(n!, { role: "admin" })).toBe(true);
    expect(isVisibleTo(n!, { role: "merchant", merchantId: "MER-B" })).toBe(false);
    expect(isVisibleTo(n!, { role: "rider", riderId: "RDR-1" })).toBe(false);
  });

  it("rejects an unknown category or an overlong description", async () => {
    expect((await call("POST", `/api/track/${TOKEN_OFD}/report`, { category: "refund", requestId: "req-00000002" })).status).toBe(400);
    expect(
      (await call("POST", `/api/track/${TOKEN_OFD}/report`, { category: "other", description: "x".repeat(501), requestId: "req-00000003" })).status,
    ).toBe(400);
    expect(notifications()).toHaveLength(0);
  });

  it("stores descriptions as plain text, without control characters", async () => {
    await call("POST", `/api/track/${TOKEN_OFD}/report`, {
      category: "other",
      description: "<img src=x onerror=alert(1)>\u0000\u0007 ok",
      requestId: "req-00000004",
    });
    expect(notifications()[0]?.report?.description).toBe("<img src=x onerror=alert(1)> ok");
  });

  it("files a retried or repeated report only once", async () => {
    const first = await call<ProblemReportReceipt>("POST", `/api/track/${TOKEN_OFD}/report`, { category: "other", requestId: "req-00000005" });
    const retry = await call<ProblemReportReceipt>("POST", `/api/track/${TOKEN_OFD}/report`, { category: "other", requestId: "req-00000005" });
    const again = await call<ProblemReportReceipt>("POST", `/api/track/${TOKEN_OFD}/report`, { category: "other", requestId: "req-00000006" });
    expect(retry.body.data).toEqual({ ...first.body.data, duplicate: true });
    expect(again.body.data.reference).toBe(first.body.data.reference);
    expect(notifications()).toHaveLength(1);
  });

  it("files concurrent submissions once", async () => {
    await Promise.all(
      Array.from({ length: 4 }, () => call("POST", `/api/track/${TOKEN_OFD}/report`, { category: "incorrect_tracking", requestId: "req-00000007" })),
    );
    expect(notifications()).toHaveLength(1);
  });

  it("is refused for an unknown token", async () => {
    expect((await call("POST", `/api/track/${"e".repeat(32)}/report`, { category: "other", requestId: "req-00000008" })).status).toBe(404);
  });
});

// ── Live location ────────────────────────────────────────────────────────────

describe("rider location in the public view", () => {
  it("appears once the rider reports a position while out for delivery", async () => {
    table("riders").set("RDR-1", makeRider("RDR-1", { currentLocation: { lat: 19.105, lng: 72.85 } })); // seeded: no fix time
    const before = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data;
    expect(before.map.rider).toBeUndefined();
    expect(before.map.riderLocationUnavailable).toBe(true);

    const patch = await getResponse(
      handlers,
      new Request(new URL("/api/riders/RDR-1/location", location.origin), {
        method: "PATCH",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${generateToken(RIDER_USER)}` },
        body: JSON.stringify({ location: { lat: 19.11, lng: 72.86 } }),
      }),
    );
    expect(patch?.status).toBe(200);
    const after = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data;
    expect(after.map.rider).toMatchObject({ position: { lat: 19.11, lng: 72.86 }, stale: false });
    expect(after.eta.confidence).toBe("high");
  });

  it("flags a position older than 5 minutes and hides one older than 30", async () => {
    const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
    table("riders").set("RDR-1", makeRider("RDR-1", { currentLocation: { lat: 19.105, lng: 72.85 }, locationUpdatedAt: minutesAgo(10) }));
    expect((await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data.map.rider?.stale).toBe(true);
    table("riders").set("RDR-1", makeRider("RDR-1", { currentLocation: { lat: 19.105, lng: 72.85 }, locationUpdatedAt: minutesAgo(45) }));
    const view = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data;
    expect(view.map.rider).toBeUndefined();
    expect(view.map.riderLocationUnavailable).toBe(true);
  });

  it("never shows another rider's position", async () => {
    table("orders").set(OFD.id, { ...OFD, riderId: "RDR-2" });
    table("riders").set("RDR-2", makeRider("RDR-2", { currentLocation: { lat: 19.2, lng: 72.9 } }));
    const view = (await call<PublicTrackingView>("GET", `/api/track/${TOKEN_OFD}`)).body.data;
    expect(JSON.stringify(view)).not.toContain("19.105");
  });
});
