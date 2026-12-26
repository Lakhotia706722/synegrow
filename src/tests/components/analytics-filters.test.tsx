import { describe, it, expect, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AnalyticsFilterBar } from "@/components/shared/analytics-filters";
import { type AnalyticsFilters } from "@/lib/types";

function setup(filters: AnalyticsFilters = { preset: "12m" }, props: { hideCompare?: boolean } = {}) {
  const onChange = vi.fn();
  render(<AnalyticsFilterBar filters={filters} onChange={onChange} {...props} />);
  return onChange;
}

describe("AnalyticsFilterBar", () => {
  it("marks the active preset", () => {
    setup({ preset: "30d" });
    expect(screen.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "12 months" })).toHaveAttribute("aria-pressed", "false");
  });

  it("selecting a fixed preset lets the URL hook derive the dates", () => {
    const onChange = setup({ preset: "12m", city: "Pune" });
    fireEvent.click(screen.getByRole("button", { name: "7 days" }));
    expect(onChange).toHaveBeenCalledWith({ preset: "7d", city: "Pune", dateFrom: undefined, dateTo: undefined });
  });

  it("custom dates are interpreted as local calendar days", () => {
    const onChange = setup({ preset: "custom" });
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-12-07" } });
    expect(onChange.mock.calls[0]![0].dateFrom).toBe(new Date(2026, 11, 1).toISOString());
    expect(onChange.mock.calls[1]![0].dateTo).toBe(new Date(2026, 11, 7, 23, 59, 59, 999).toISOString());
  });

  it("flags an inverted custom range", () => {
    setup({
      preset: "custom",
      dateFrom: new Date(2026, 11, 10).toISOString(),
      dateTo: new Date(2026, 11, 1).toISOString(),
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Start date must be on or before end date");
  });

  it("applies city and service filters from the expanded panel", () => {
    const onChange = setup();
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    fireEvent.change(screen.getByLabelText("Delivery city"), { target: { value: "Delhi" } });
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: "sameDay" } });
    expect(onChange).toHaveBeenNthCalledWith(1, expect.objectContaining({ city: "Delhi" }));
    expect(onChange).toHaveBeenNthCalledWith(2, expect.objectContaining({ serviceType: "sameDay" }));
  });

  it("hides the comparison toggle where it does not apply", () => {
    setup({ preset: "12m" }, { hideCompare: true });
    fireEvent.click(screen.getByRole("button", { name: /Filters/ }));
    expect(screen.queryByLabelText("Compare with previous period")).not.toBeInTheDocument();
  });

  it("reset clears every filter", () => {
    const onChange = setup({ preset: "7d", city: "Pune", compare: true });
    fireEvent.click(screen.getByRole("button", { name: /Reset/ }));
    expect(onChange).toHaveBeenCalledWith({});
  });
});
