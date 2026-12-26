import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useToast } from "@/hooks/use-toast";

describe("useToast", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useToast());
    act(() => {
      result.current.toasts.forEach((t) => result.current.dismiss(t.id));
    });
  });

  it("adds a toast and auto-dismisses after 5 seconds", () => {
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.toast({ title: "Hello" });
    });

    expect(result.current.toasts).toHaveLength(1);
    expect(result.current.toasts[0]!.title).toBe("Hello");
    expect(result.current.toasts[0]!.variant).toBe("default");

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(result.current.toasts).toHaveLength(0);
  });

  it("supports manual dismiss", () => {
    const { result } = renderHook(() => useToast());

    let id: string;
    act(() => {
      id = result.current.toast({ title: "Dismiss me" });
    });

    expect(result.current.toasts).toHaveLength(1);

    act(() => {
      result.current.dismiss(id!);
    });

    expect(result.current.toasts).toHaveLength(0);
    vi.useRealTimers();
  });

  it("sets variant correctly", () => {
    vi.useRealTimers();
    const { result } = renderHook(() => useToast());

    act(() => {
      result.current.toast({ title: "Success", variant: "success" });
    });

    expect(result.current.toasts[0]!.variant).toBe("success");
  });
});
