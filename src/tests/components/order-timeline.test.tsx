import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { buildTimeline } from "@/features/tracking";
import { type TimelineEntry, type TrackingEvent } from "@/lib/types";

const T0 = new Date("2026-12-01T10:00:00.000Z").getTime();
const t = (min: number) => new Date(T0 + min * 60_000).toISOString();

const events: TrackingEvent[] = [
  { id: "e1", orderId: "o", status: "created", timestamp: t(0), description: "Order created" },
  { id: "e2", orderId: "o", status: "assigned", timestamp: t(3), description: "Assigned to Arjun Mehta (RDR-0001)" },
  { id: "e3", orderId: "o", status: "assigned", timestamp: t(4), description: "Offer declined by Kabir", visibility: "internal" },
  { id: "e4", orderId: "o", status: "outForDelivery", timestamp: t(35), description: "Arjun is on the way" },
  { id: "e5", orderId: "o", status: "failed", timestamp: t(50), description: "Customer refused at door", reason: "customer_refused" },
];

describe("OrderTimeline", () => {
  it("renders an ordered list with each step's state for screen readers", () => {
    const entries = buildTimeline({ status: "inTransit", createdAt: t(0) }, events.slice(0, 2), { audience: "merchant" });
    render(<OrderTimeline entries={entries} label="Shipment progress" />);
    const list = screen.getByRole("list", { name: "Shipment progress" });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining("Order placed, Completed"), expect.stringContaining("In transit, Current step")]),
    );
    expect(items.find((li) => li.getAttribute("aria-current") === "step")).toHaveTextContent("In transit");
    expect(within(list).getByText(/Delivered/).closest("li")).toHaveTextContent("Upcoming");
  });

  it("shows times, and says so when a step has none", () => {
    const entries = buildTimeline({ status: "pickedUp", createdAt: t(0) }, [events[0]!], { audience: "merchant" });
    render(<OrderTimeline entries={entries} />);
    expect(screen.getAllByText("Time not recorded").length).toBeGreaterThan(0);
    expect(document.querySelector(`time[datetime="${t(0)}"]`)).not.toBeNull();
  });

  it("public mode shows no internal events, rider names, descriptions or failure reasons", () => {
    const entries = buildTimeline({ status: "failed", createdAt: t(0) }, events, { audience: "public" });
    render(<OrderTimeline entries={entries} />);
    const text = document.body.textContent ?? "";
    expect(text).not.toMatch(/Arjun|Kabir|refused|Reason/);
    expect(screen.getByText("Delivery attempt unsuccessful")).toBeInTheDocument();
  });

  it("internal mode shows descriptions and the failure reason, with the step marked as failed", () => {
    const entries = buildTimeline({ status: "failed", createdAt: t(0) }, events, { audience: "admin" });
    render(<OrderTimeline entries={entries} />);
    expect(screen.getByText("Reason: Customer refused")).toBeInTheDocument();
    expect(screen.getByText("Offer declined by Kabir")).toBeInTheDocument();
    expect(screen.getByText("Delivery attempt failed").closest("li")).toHaveTextContent("Did not complete");
  });

  it("long text wraps instead of overflowing narrow screens", () => {
    const entries: TimelineEntry[] = [
      { id: "a", kind: "created", state: "current", title: "Order placed", description: "x".repeat(300), at: t(0) },
    ];
    render(<OrderTimeline entries={entries} />);
    expect(screen.getByText("x".repeat(300))).toHaveClass("break-words");
  });

  it("an empty timeline says there is nothing yet", () => {
    render(<OrderTimeline entries={[]} />);
    expect(screen.getByText("No tracking updates yet.")).toBeInTheDocument();
  });
});
