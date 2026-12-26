import { describe, it, expect, vi, beforeEach } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useReducedMotion } from "@/lib/animations/use-reduced-motion";

function mockMatchMedia(matches: boolean) {
  const listeners: Array<(e: MediaQueryListEvent) => void> = [];
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockReturnValue({
      matches,
      addEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => {
        listeners.push(fn);
      },
      removeEventListener: (_: string, fn: (e: MediaQueryListEvent) => void) => {
        const idx = listeners.indexOf(fn);
        if (idx >= 0) listeners.splice(idx, 1);
      },
    }),
  });
  return listeners;
}

describe("useReducedMotion", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("returns false when motion is not reduced", () => {
    mockMatchMedia(false);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
  });

  it("returns true when motion is reduced", () => {
    mockMatchMedia(true);
    const { result } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(true);
  });
});

describe("useReducedMotion during server render and hydration", () => {
  function Probe() {
    return <span data-testid="probe">{useReducedMotion() ? "reduced" : "full"}</span>;
  }

  it("server render assumes no preference, whatever the visitor's setting", async () => {
    mockMatchMedia(true);
    const { renderToString } = await import("react-dom/server");
    expect(renderToString(<Probe />)).toContain("full");
  });

  it("hydrates without a mismatch, then applies the real setting", async () => {
    mockMatchMedia(true);
    const { renderToString } = await import("react-dom/server");
    const { hydrateRoot } = await import("react-dom/client");
    const container = document.createElement("div");
    container.innerHTML = renderToString(<Probe />);
    document.body.appendChild(container);
    const recoverable = vi.fn();
    await act(async () => {
      hydrateRoot(container, <Probe />, { onRecoverableError: recoverable });
    });
    expect(recoverable).not.toHaveBeenCalled();
    expect(container.textContent).toBe("reduced");
    container.remove();
  });

  it("follows a live change of the setting", () => {
    let matches = false;
    const listeners: Array<() => void> = [];
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn(() => ({
        get matches() {
          return matches;
        },
        addEventListener: (_: string, fn: () => void) => listeners.push(fn),
        removeEventListener: () => {},
      })),
    });
    const { result, rerender } = renderHook(() => useReducedMotion());
    expect(result.current).toBe(false);
    matches = true;
    act(() => listeners.forEach((fn) => fn()));
    rerender();
    expect(result.current).toBe(true);
  });
});
