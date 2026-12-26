import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/mock/setup", () => ({ startMockApi: vi.fn(async () => {}) }));
vi.mock("@/lib/api/session", () => ({ readSessionToken: () => "staff-session-token", SESSION_STORAGE_KEY: "k" }));

const { api } = await import("@/lib/api/client");

const calls: { url: string; headers: Headers }[] = [];
beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, headers: new Headers(init.headers) });
      return new Response(JSON.stringify({ success: true, data: {} }), { headers: { "Content-Type": "application/json" } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const TOKEN = "a".repeat(32);

describe("public tracking client", () => {
  it("never sends a staff session to public tracking endpoints", async () => {
    await api.track.get(TOKEN);
    await api.track.lookupAwb({ awb: "SYN1", phoneLast4: "1234" });
    await api.track.requestOtp({ purpose: "lookup", phone: "+919876543210" });
    await api.track.verifyOtp({ challengeId: "c", code: "123456" });
    await api.track.report(TOKEN, { category: "other", requestId: "req-00000001" });
    expect(calls).toHaveLength(5);
    for (const c of calls) expect(c.headers.get("Authorization")).toBeNull();
  });

  it("still sends the session to staff endpoints", async () => {
    await api.notifications.list();
    expect(calls[0]?.headers.get("Authorization")).toBe("Bearer staff-session-token");
  });

  it("sends the delivery-code session in a header, never in the URL", async () => {
    const session = "s".repeat(32);
    await api.track.deliveryCode(TOKEN, session);
    expect(calls[0]?.url).toBe(`/api/track/${TOKEN}/delivery-code`);
    expect(calls[0]?.url).not.toContain(session);
    expect(calls[0]?.headers.get("X-Tracking-Session")).toBe(session);
  });

  it("puts no phone number or code in any URL", async () => {
    await api.track.requestOtp({ purpose: "lookup", phone: "+919876543210" });
    await api.track.verifyOtp({ challengeId: "c", code: "123456" });
    for (const c of calls) {
      expect(c.url).not.toContain("9876543210");
      expect(c.url).not.toContain("123456");
    }
  });
});
