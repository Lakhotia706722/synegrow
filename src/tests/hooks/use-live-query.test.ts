import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

let emit: (() => void) | null = null;

vi.mock("@/lib/mock/sync", () => ({
  onDataChange: vi.fn((_type: string, cb: () => void) => {
    emit = cb;
    return () => {
      emit = null;
    };
  }),
}));

const { useLiveQuery } = await import("@/hooks/use-live-query");

beforeEach(() => {
  emit = null;
});

describe("useLiveQuery", () => {
  it("loads data for a key", async () => {
    const fetcher = vi.fn().mockResolvedValue(42);
    const { result } = renderHook(() => useLiveQuery("k1", fetcher));
    await waitFor(() => expect(result.current.data).toBe(42));
    expect(result.current.loading).toBe(false);
  });

  it("does nothing until a key is available", () => {
    const fetcher = vi.fn().mockResolvedValue(1);
    renderHook(() => useLiveQuery(null, fetcher));
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refetches when another tab broadcasts an order change", async () => {
    let n = 0;
    const fetcher = vi.fn(async () => ++n);
    const { result } = renderHook(() => useLiveQuery("k1", fetcher));
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => emit?.());
    await waitFor(() => expect(result.current.data).toBe(2));
  });

  it("refetches when the key changes and keeps previous data meanwhile", async () => {
    let resolveSecond: (v: string) => void = () => {};
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("first")
      .mockImplementationOnce(() => new Promise((r) => (resolveSecond = r)));
    const { result, rerender } = renderHook(({ k }) => useLiveQuery(k, fetcher), { initialProps: { k: "a" } });
    await waitFor(() => expect(result.current.data).toBe("first"));
    rerender({ k: "b" });
    await waitFor(() => expect(result.current.loading).toBe(true));
    expect(result.current.data).toBe("first");
    act(() => resolveSecond("second"));
    await waitFor(() => expect(result.current.data).toBe("second"));
  });

  it("surfaces errors and recovers on retry", async () => {
    const fetcher = vi.fn().mockRejectedValueOnce(new Error("boom")).mockResolvedValueOnce("ok");
    const { result } = renderHook(() => useLiveQuery("k1", fetcher));
    await waitFor(() => expect(result.current.error).toBe("boom"));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.data).toBe("ok"));
    expect(result.current.error).toBeNull();
  });

  it("ignores a stale response that resolves after the key changed", async () => {
    let resolveStale: (v: string) => void = () => {};
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockImplementationOnce(() => new Promise((r) => (resolveStale = r)))
      .mockResolvedValueOnce("fresh");
    const { result, rerender } = renderHook(({ k }) => useLiveQuery(k, fetcher), { initialProps: { k: "a" } });
    rerender({ k: "b" });
    await waitFor(() => expect(result.current.data).toBe("fresh"));
    act(() => resolveStale("stale"));
    expect(result.current.data).toBe("fresh");
  });
});
