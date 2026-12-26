import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { Reveal } from "@/components/motion/reveal";

function mockMatchMedia(matches: boolean) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockReturnValue({
      matches,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  });
}

describe("Reveal", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("renders children", () => {
    mockMatchMedia(false);
    render(<Reveal>Hello world</Reveal>);
    expect(screen.getByText("Hello world")).toBeInTheDocument();
  });

  it("renders plain div with reduced motion", () => {
    mockMatchMedia(true);
    render(<Reveal data-testid="reveal">Content</Reveal>);
    const el = screen.getByTestId("reveal");
    expect(el.tagName).toBe("DIV");
    expect(el).toHaveTextContent("Content");
  });
});
