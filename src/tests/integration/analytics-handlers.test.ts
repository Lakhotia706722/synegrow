import { describe, it, expect, vi, beforeEach } from "vitest";
import { getResponse } from "msw";
import { type MerchantKPIs, type Order, type Rider, type RiderMetrics, type AnalyticsSummary, type User } from "@/lib/types";
import { generateToken } from "@/features/auth/service";
import { at, makeOrder, makeRider } from "../fixtures/analytics-orders";

const user = (id: string, role: User["role"], merchantId?: string): User => ({
  id, name: id, email: `${id}@example.test`, phone: "+919550000000", role, merchantId, password: "", createdAt: at(2026, 1, 1),
});
const ADMIN = user("USR-ADMIN", "admin");
const MERCHANT_A = user("USR-MA", "merchant", "MER-A");
const RIDER = user("USR-R", "rider");

const store: { orders: Order[]; riders: Rider[]; users: User[] } = { orders: [], riders: [], users: [ADMIN, MERCHANT_A, RIDER] };

vi.mock("@/lib/mock/db", () => ({
  getAll: vi.fn(async (name: "orders" | "riders" | "users") => structuredClone(store[name])),
  getById: vi.fn(async (name: "users", id: string) => structuredClone(store[name].find((u) => u.id === id))),
}));

const { analyticsHandlers } = await import("@/lib/mock/handlers/analytics");

/** Signed in as the platform admin unless `as` says otherwise (Phase 7.0: every call needs a session). */
async function call<T>(path: string, as: User | null = ADMIN): Promise<{ status: number; body: { success: boolean; data: T } }> {
  const headers = as ? { Authorization: `Bearer ${generateToken(as)}` } : undefined;
  const res = await getResponse(analyticsHandlers, new Request(new URL(path, location.origin), { headers }));
  if (!res) throw new Error(`No handler for ${path}`);
  return { status: res.status, body: (await res.json()) as { success: boolean; data: T } };
}

beforeEach(() => {
  store.riders = [makeRider("RDR-A"), makeRider("RDR-B")];
  store.orders = [
    makeOrder({ merchantId: "MER-A", status: "delivered", riderId: "RDR-A", createdAt: at(2026, 12, 10), city: "Mumbai" }),
    makeOrder({ merchantId: "MER-A", status: "failed", riderId: "RDR-A", createdAt: at(2026, 12, 11), city: "Delhi", pinCode: "110001" }),
    makeOrder({ merchantId: "MER-A", status: "delivered", createdAt: at(2026, 11, 20), city: "Mumbai" }),
    makeOrder({ merchantId: "MER-A", status: "delivered", createdAt: at(2026, 11, 21), city: "Delhi", pinCode: "110001" }),
    makeOrder({ merchantId: "MER-B", status: "delivered", riderId: "RDR-B", createdAt: at(2026, 12, 10) }),
    makeOrder({ merchantId: "MER-B", status: "delivered", riderId: "RDR-B", createdAt: at(2026, 12, 12) }),
  ];
});

describe("analytics handlers", () => {
  it("rejects queries without a merchantId", async () => {
    const res = await call("/api/analytics/kpis");
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it("rejects unknown service types", async () => {
    const res = await call("/api/analytics/revenue?merchantId=MER-A&serviceType=teleport");
    expect(res.status).toBe(400);
  });

  it("never mixes merchants' orders", async () => {
    const a = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-A");
    const b = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-B");
    expect(a.body.data.totalOrders).toBe(4);
    expect(b.body.data.totalOrders).toBe(2);
  });

  it("returns empty metrics for a merchant with no orders", async () => {
    const res = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-NONE");
    expect(res.status).toBe(200);
    expect(res.body.data.totalOrders).toBe(0);
  });

  it("only exposes riders who handled the merchant's own orders", async () => {
    const res = await call<RiderMetrics>("/api/analytics/riders?merchantId=MER-A");
    expect(res.body.data.byRider.map((r) => r.riderId)).toEqual(["RDR-A"]);
  });

  it("applies city and service filters to the comparison period too", async () => {
    const from = new Date(2026, 11, 6).toISOString();
    const to = new Date(2026, 11, 15, 23, 59, 59, 999).toISOString();
    const res = await call<MerchantKPIs>(
      `/api/analytics/kpis?merchantId=MER-A&dateFrom=${from}&dateTo=${to}&city=Mumbai&compare=true`,
    );
    // Current: 10 Dec Mumbai. Previous window (26 Nov–5 Dec) has no Mumbai orders; the 20/21 Nov ones fall outside.
    expect(res.body.data.totalOrders).toBe(1);
    expect(res.body.data.comparisons?.totalOrders).toEqual({ current: 1, previous: 0, changePercent: null });
  });

  it("compares against an equal-length previous window", async () => {
    const from = new Date(2026, 11, 1).toISOString();
    const to = new Date(2026, 11, 20, 23, 59, 59, 999).toISOString();
    const res = await call<MerchantKPIs>(`/api/analytics/kpis?merchantId=MER-A&dateFrom=${from}&dateTo=${to}&compare=true`);
    expect(res.body.data.comparisons?.totalOrders).toMatchObject({ current: 2, previous: 2, changePercent: 0 });
  });

  it("keeps the dashboard summary consistent with the KPI endpoint", async () => {
    const summary = await call<AnalyticsSummary>("/api/analytics/summary?merchantId=MER-A");
    const kpis = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-A");
    expect(summary.body.data.totalOrders).toBe(kpis.body.data.totalOrders);
    expect(summary.body.data.onTimeRate * 100).toBeCloseTo(kpis.body.data.onTimeRate);
    expect(summary.body.data.revenueTodayPaise).toBe(kpis.body.data.bookedChargesPaise);
  });

  it("reflects newly persisted orders on the next request", async () => {
    const before = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-A");
    store.orders.push(makeOrder({ merchantId: "MER-A", status: "created" }));
    const after = await call<MerchantKPIs>("/api/analytics/kpis?merchantId=MER-A");
    expect(after.body.data.totalOrders).toBe(before.body.data.totalOrders + 1);
    expect(after.body.data.pendingOrders).toBe(before.body.data.pendingOrders + 1);
  });
});

describe("analytics handlers: who may see what (Phase 7.0)", () => {
  it("refuses a request with no session", async () => {
    const res = await call("/api/analytics/kpis?merchantId=MER-A", null);
    expect(res.status).toBe(401);
  });

  it("refuses a rider, who has no analytics permission", async () => {
    const res = await call("/api/analytics/kpis?merchantId=MER-A", RIDER);
    expect(res.status).toBe(403);
  });

  it("gives a merchant their own business without naming it", async () => {
    const res = await call<MerchantKPIs>("/api/analytics/kpis", MERCHANT_A);
    expect(res.status).toBe(200);
    expect(res.body.data.totalOrders).toBe(4);
  });

  it("refuses a merchant who asks for another merchant's analytics", async () => {
    for (const path of ["kpis", "revenue", "riders", "summary"]) {
      const res = await call(`/api/analytics/${path}?merchantId=MER-B`, MERCHANT_A);
      expect(res.status, path).toBe(403);
    }
  });

  it("keeps the summary scoped to the merchant when no merchantId is given", async () => {
    const res = await call<AnalyticsSummary>("/api/analytics/summary", MERCHANT_A);
    expect(res.body.data.totalOrders).toBe(4);
  });
});
