import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { type PublicTrackingView } from "@/lib/types";

class ApiClientError extends Error {
  constructor(public code: string, message: string, public status: number) {
    super(message);
  }
}
const get = vi.fn();
vi.mock("@/lib/api/client", () => ({ api: { track: { get: (...a: unknown[]) => get(...a) } }, ApiClientError }));

const { broadcastChange } = await import("@/lib/mock/sync");
const { useTrackingView, TRACKING_REFRESH_MIN_MS } = await import("@/hooks/use-tracking-view");

const TOKEN = "a".repeat(32);
const viewWith = (stage: PublicTrackingView["stage"]) => ({ awb: "SYN1", stage }) as PublicTrackingView;

/** Lets resolved mocks settle and moves fake time forward. */
async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function setVisibility(state: "visible" | "hidden") {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "Date"] });
  get.mockReset();
  get.mockResolvedValue(viewWith("in_transit"));
  setVisibility("visible");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("useTrackingView", () => {
  it("loads the shipment once on mount", async () => {
    const { result } = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith(TOKEN);
    expect(result.current.view?.stage).toBe("in_transit");
    expect(result.current.loading).toBe(false);
  });

  it("refreshes after a change in this tab, at most once per window however many notices arrive", async () => {
    const { result } = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    get.mockResolvedValue(viewWith("out_for_delivery"));
    act(() => {
      for (let i = 0; i < 10; i++) broadcastChange("rider-updated", { id: "RDR-1" });
      broadcastChange("order-updated", { id: "ORD-1" });
    });
    await advance(TRACKING_REFRESH_MIN_MS);
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.current.view?.stage).toBe("out_for_delivery");
  });

  it("refreshes after a change in another tab", async () => {
    const { result } = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    get.mockResolvedValue(viewWith("delivered"));
    const otherTab = new BroadcastChannel("synegrow-data-sync");
    otherTab.postMessage({ type: "order-updated", payload: { id: "ORD-1" }, timestamp: Date.now() });
    otherTab.close();
    // Cross-context delivery runs on the real event loop (setImmediate isn't faked).
    await act(async () => {
      for (let i = 0; i < 50; i++) await new Promise((r) => setImmediate(r));
    });
    await advance(TRACKING_REFRESH_MIN_MS);
    expect(get).toHaveBeenCalledTimes(2);
    expect(result.current.view?.stage).toBe("delivered");
  });

  it("waits while the tab is hidden and catches up when it's visible again", async () => {
    renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    setVisibility("hidden");
    act(() => broadcastChange("order-updated", { id: "ORD-1" }));
    await advance(TRACKING_REFRESH_MIN_MS * 3);
    expect(get).toHaveBeenCalledTimes(1);
    act(() => setVisibility("visible"));
    await advance(TRACKING_REFRESH_MIN_MS);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("does not poll when nothing changes", async () => {
    renderHook(() => useTrackingView(TOKEN));
    await advance(10 * 60_000);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("keeps the last good data when a refresh fails", async () => {
    const { result } = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    get.mockRejectedValue(new TypeError("Failed to fetch"));
    act(() => broadcastChange("order-updated", { id: "ORD-1" }));
    await advance(TRACKING_REFRESH_MIN_MS);
    expect(result.current.view?.stage).toBe("in_transit");
    expect(result.current.error?.kind).toBe("network");
  });

  it("drops the data when the link turns out to be expired or unknown", async () => {
    const { result } = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    get.mockRejectedValue(new ApiClientError("TRACKING_EXPIRED", "expired", 410));
    act(() => result.current.refresh());
    await advance(0);
    expect(result.current.view).toBeNull();
    expect(result.current.error?.kind).toBe("expired");
  });

  it("classifies not-found and rate-limited answers", async () => {
    get.mockRejectedValueOnce(new ApiClientError("TRACKING_NOT_FOUND", "nf", 404));
    const a = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    expect(a.result.current.error?.kind).toBe("not_found");
    a.unmount();
    get.mockRejectedValueOnce(new ApiClientError("RATE_LIMITED", "Too many attempts. Try again in 3 minutes.", 429));
    const b = renderHook(() => useTrackingView(TOKEN));
    await advance(0);
    expect(b.result.current.error).toEqual({ kind: "rate_limited", message: "Too many attempts. Try again in 3 minutes." });
  });
});
