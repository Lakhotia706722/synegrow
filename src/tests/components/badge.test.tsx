import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "@/components/ui/badge";

describe("Badge", () => {
  it("renders with default variant", () => {
    render(<Badge>Default</Badge>);
    expect(screen.getByText("Default")).toBeInTheDocument();
  });

  it("renders success variant", () => {
    render(<Badge variant="success">Active</Badge>);
    const el = screen.getByText("Active");
    expect(el.className).toContain("text-success");
  });

  it("renders warning variant", () => {
    render(<Badge variant="warning">Pending</Badge>);
    const el = screen.getByText("Pending");
    expect(el.className).toContain("text-warning");
  });

  it("renders destructive variant", () => {
    render(<Badge variant="destructive">Error</Badge>);
    const el = screen.getByText("Error");
    expect(el.className).toContain("text-destructive");
  });
});
