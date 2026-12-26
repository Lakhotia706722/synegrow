import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { CountUp } from "@/components/motion/count-up";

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

vi.mock("motion/react", () => ({
  useInView: () => true,
}));

describe("CountUp", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("shows final value immediately with reduced motion", () => {
    mockMatchMedia(true);
    render(<CountUp to={1234} prefix="₹" />);
    expect(screen.getByText("₹1234")).toBeInTheDocument();
  });

  it("shows prefix and suffix", () => {
    mockMatchMedia(true);
    render(<CountUp to={99} suffix="%" decimals={1} />);
    expect(screen.getByText("99.0%")).toBeInTheDocument();
  });

  it("has tabular-nums class", () => {
    mockMatchMedia(true);
    render(<CountUp to={42} />);
    const el = screen.getByText("42");
    expect(el.className).toContain("tabular-nums");
  });
});
