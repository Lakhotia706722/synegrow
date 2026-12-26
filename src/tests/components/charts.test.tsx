import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";

const chart = {
  setOption: vi.fn(),
  on: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
};

vi.mock("echarts/core", () => ({ use: vi.fn(), init: vi.fn(() => chart) }));
vi.mock("echarts/renderers", () => ({ CanvasRenderer: {} }));
vi.mock("echarts/charts", () => ({ LineChart: {}, BarChart: {}, PieChart: {} }));
vi.mock("echarts/components", () => ({ GridComponent: {}, TooltipComponent: {}, LegendComponent: {} }));

const { BarChart, DonutChart, LineChart } = await import("@/components/charts");

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

beforeEach(() => {
  vi.clearAllMocks();
  document.documentElement.style.setProperty("--chart-1", "rgb(1, 2, 3)");
});

type SetOptionArg = { series: Array<{ data: unknown[]; type: string }>; animation: boolean };
const lastOption = () => chart.setOption.mock.calls.at(-1)?.[0] as SetOptionArg;

describe("chart components", () => {
  it("shows an empty state instead of initialising ECharts when there is no data", () => {
    render(<BarChart categories={[]} series={[]} ariaLabel="Orders by city" />);
    expect(screen.getByText("No data for the selected filters")).toBeInTheDocument();
    expect(chart.setOption).not.toHaveBeenCalled();
  });

  it("initialises lazily, applies the option, and exposes a text summary", async () => {
    render(
      <BarChart
        categories={["Mumbai", "Pune"]}
        series={[{ name: "Orders", data: [5, 2] }]}
        ariaLabel="Orders by city"
      />,
    );
    await waitFor(() => expect(chart.setOption).toHaveBeenCalled());
    expect(lastOption().series[0]).toMatchObject({ type: "bar", data: [5, 2] });
    expect(screen.getByRole("figure", { name: "Orders by city" })).toBeInTheDocument();
    expect(screen.getByText(/Mumbai: Orders 5; Pune: Orders 2/)).toBeInTheDocument();
  });

  it("reads palette colours from CSS variables", async () => {
    render(<LineChart series={[{ name: "Orders", data: [{ timestamp: "2026-12-01", value: 3 }] }]} ariaLabel="Trend" />);
    await waitFor(() => expect(chart.setOption).toHaveBeenCalled());
    expect(JSON.stringify(lastOption())).toContain("rgb(1, 2, 3)");
  });

  it("re-applies the option when the theme class changes", async () => {
    render(<LineChart series={[{ name: "Orders", data: [{ timestamp: "2026-12-01", value: 3 }] }]} ariaLabel="Trend" />);
    await waitFor(() => expect(chart.setOption).toHaveBeenCalledTimes(1));
    await act(async () => {
      document.documentElement.classList.toggle("dark");
    });
    await waitFor(() => expect(chart.setOption).toHaveBeenCalledTimes(2));
  });

  it("forwards slice clicks with the datum key", async () => {
    const onSliceClick = vi.fn();
    render(
      <DonutChart
        data={[
          { key: "instant", name: "60-minute", value: 4 },
          { key: "nextDay", name: "Next-day", value: 1 },
        ]}
        ariaLabel="Service mix"
        onSliceClick={onSliceClick}
      />,
    );
    await waitFor(() => expect(chart.on).toHaveBeenCalledWith("click", expect.any(Function)));
    const handler = chart.on.mock.calls[0]![1] as (p: unknown) => void;
    handler({ name: "Next-day", dataIndex: 1 });
    expect(onSliceClick).toHaveBeenCalledWith(expect.objectContaining({ key: "nextDay" }));
  });

  it("disposes the chart instance on unmount", async () => {
    const { unmount } = render(
      <BarChart categories={["A"]} series={[{ name: "S", data: [1] }]} ariaLabel="Chart" />,
    );
    await waitFor(() => expect(chart.setOption).toHaveBeenCalled());
    unmount();
    expect(chart.dispose).toHaveBeenCalledOnce();
  });

  it("initialises once data arrives after an empty first render", async () => {
    const { rerender } = render(<BarChart categories={[]} series={[]} ariaLabel="Chart" />);
    rerender(<BarChart categories={["A"]} series={[{ name: "S", data: [1] }]} ariaLabel="Chart" />);
    await waitFor(() => expect(chart.setOption).toHaveBeenCalled());
  });
});
