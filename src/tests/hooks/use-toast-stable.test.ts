import { describe, it, expect } from "vitest";
import { renderHook } from "@testing-library/react";
import { useToast } from "@/hooks/use-toast";

describe("useToast", () => {
  it("returns the same toast function on every render, so effects that depend on it don't loop", () => {
    const { result, rerender } = renderHook(() => useToast());
    const first = result.current.toast;
    rerender();
    result.current.toast({ title: "Saved" });
    rerender();
    expect(result.current.toast).toBe(first);
  });
});
