import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type Order } from "@/lib/types";
import {
  computeDeliveryPerformance,
  computeKPIs,
  computeRevenueBreakdown,
  computeTimeSeries,
} from "@/features/analytics";
import { makeOrder } from "../fixtures/analytics-orders";

const push = vi.fn();
let search = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/merchant/analytics",
  useSearchParams: () => search,
}));

vi.mock("@/stores/auth", () => ({
  useAuthStore: (sel: (s: { user: { merchantId: string } }) => unknown) => sel({ user: { merchantId: "MER-A" } }),
}));

vi.mock("motion/react", () => ({ useInView: () => true }));

vi.mock("@/components/charts", () => ({
  LineChart: ({ ariaLabel }: { ariaLabel: string }) => <div role="img" aria-label={ariaLabel} />,
  DonutChart: ({
    ariaLabel,
    data,
    onSliceClick,
  }: {
    ariaLabel: string;
    data: Array<{ key: string; name: string; value: number }>;
    onSliceClick?: (d: { key: string }) => void;
  }) => (
    <div role="group" aria-label={ariaLabel}>
      {data.map((d) => (
        <button key={d.key} type="button" onClick={() => onSliceClick?.(d)}>
          {d.name}: {d.value}
        </button>
      ))}
    </div>
  ),
}));

let orders: Order[] = [];
let previous: Order[] | undefined;
const kpis = vi.fn(async () => computeKPIs(orders, previous));

vi.mock("@/lib/api/client", () => ({
  api: {
    analytics: {
      kpis: () => kpis(),
      timeSeries: async () => computeTimeSeries(orders, { granularity: "week" }),
      deliveryPerformance: async () => computeDeliveryPerformance(orders),
      revenue: async () => computeRevenueBreakdown(orders),
    },
  },
}));

const { OverviewView } = await import("@/app/merchant/analytics/overview-view");

function card(label: string) {
  return within(screen.getByText(label).closest<HTMLElement>('[data-slot="card"]')!);
}

beforeEach(() => {
  push.mockClear();
  kpis.mockClear();
  search = new URLSearchParams();
  previous = undefined;
  orders = [
    makeOrder({ status: "delivered", serviceType: "instant", durationMin: 30 }),
    makeOrder({ status: "delivered", serviceType: "nextDay", durationMin: 600, codAmountPaise: 10_000 }),
    makeOrder({ status: "failed" }),
    makeOrder({ status: "inTransit" }),
  ];
});

describe("Analytics overview", () => {
  it("renders KPIs computed from the order data", async () => {
    render(<OverviewView />);
    await waitFor(() => expect(card("Total orders").getByLabelText("4")).toBeInTheDocument());
    expect(card("Delivered").getByLabelText("2")).toBeInTheDocument();
    expect(card("Pending").getByLabelText("1")).toBeInTheDocument();
    expect(card("Delivery success rate").getByLabelText("66.7%")).toBeInTheDocument();
    expect(card("On-time delivery").getByLabelText("100.0%")).toBeInTheDocument();
  });

  it("shows comparison deltas when the previous period is requested", async () => {
    search = new URLSearchParams("compare=1");
    previous = [makeOrder(), makeOrder()];
    render(<OverviewView />);
    await waitFor(() => expect(card("Total orders").getByText("+100.0%")).toBeInTheDocument());
  });

  it("drills from an outcome slice to the filtered orders list", async () => {
    render(<OverviewView />);
    const outcomes = await screen.findByRole("group", { name: "Orders by outcome" });
    fireEvent.click(within(outcomes).getByRole("button", { name: /Failed/ }));
    expect(push).toHaveBeenCalledOnce();
    const url = new URL(push.mock.calls[0]![0] as string, "http://localhost");
    expect(url.pathname).toBe("/merchant/orders");
    expect(url.searchParams.get("status")).toBe("failed");
    expect(url.searchParams.get("dateFrom")).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("drills from a service slice using the service key", async () => {
    render(<OverviewView />);
    const mix = await screen.findByRole("group", { name: "Orders by service type" });
    fireEvent.click(within(mix).getByRole("button", { name: /Next-day/ }));
    expect(new URL(push.mock.calls[0]![0] as string, "http://localhost").searchParams.get("serviceType")).toBe("nextDay");
  });

  it("handles a merchant with no orders", async () => {
    orders = [];
    render(<OverviewView />);
    await waitFor(() => expect(card("Total orders").getByLabelText("0")).toBeInTheDocument());
    expect(card("Booked charges").getByLabelText("₹0")).toBeInTheDocument();
  });

  it("shows an error with a working retry", async () => {
    kpis.mockRejectedValueOnce(new Error("Network down"));
    render(<OverviewView />);
    const alerts = await screen.findAllByRole("alert");
    const alert = alerts.find((a) => a.textContent?.includes("Could not load KPIs"))!;
    expect(alert).toHaveTextContent("Network down");
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(card("Total orders").getByLabelText("4")).toBeInTheDocument());
  });
});
