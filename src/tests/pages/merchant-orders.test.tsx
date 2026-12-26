import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { type Order, type PaginatedResponse } from "@/lib/types";
import { makeOrder } from "../fixtures/analytics-orders";

/**
 * Regression tests for the merchant orders list (Phase 5 behaviour). Written
 * before the table was extracted into the shared OrdersTable, and kept
 * unchanged afterwards.
 */

const push = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/merchant/orders",
  useSearchParams: () => search,
}));
vi.mock("@/stores/auth", () => ({
  useAuthStore: (sel: (s: { user: { merchantId: string } }) => unknown) => sel({ user: { merchantId: "MER-A" } }),
}));

const list = vi.fn();
const act = vi.fn();
vi.mock("@/lib/api/client", () => ({ api: { orders: { list: (...a: unknown[]) => list(...a), act: (...a: unknown[]) => act(...a) } } }));

const { default: OrdersListPage } = await import("@/app/merchant/orders/orders-view");

function page(items: Order[], total = items.length, perPage = 20): PaginatedResponse<Order> {
  return { items, total, page: 1, perPage, totalPages: Math.ceil(total / perPage) };
}

let orders: Order[];
beforeEach(() => {
  push.mockReset();
  list.mockReset();
  act.mockReset();
  search = new URLSearchParams();
  orders = [
    { ...makeOrder({ status: "created", totalPaise: 12_345_00 }), version: 3 },
    makeOrder({ status: "delivered", city: "Delhi", pinCode: "110001" }),
  ];
  list.mockResolvedValue(page(orders));
  act.mockResolvedValue({});
});

const lastFilters = () => list.mock.calls.at(-1)?.[0] as Record<string, unknown>;

describe("merchant orders list", () => {
  it("lists the merchant's orders with ID, AWB, city, service, status, amount and date", async () => {
    render(<OrdersListPage />);
    const row = (await screen.findByText(orders[0]!.id)).closest("tr")!;
    const cells = within(row);
    expect(cells.getByText(orders[0]!.awb)).toBeInTheDocument();
    expect(cells.getByText("Mumbai")).toBeInTheDocument();
    expect(cells.getByText("60-Minute Delivery")).toBeInTheDocument();
    expect(cells.getByText("created")).toBeInTheDocument();
    expect(cells.getByText("₹12,345")).toBeInTheDocument();
    expect(lastFilters()).toMatchObject({ merchantId: "MER-A", page: 1, perPage: 20, sortBy: "createdAt", sortOrder: "desc" });
    expect(screen.getByText("2 orders")).toBeInTheDocument();
  });

  it("opens an order from its row", async () => {
    render(<OrdersListPage />);
    fireEvent.click(await screen.findByText(orders[1]!.awb));
    expect(push).toHaveBeenCalledWith(`/merchant/orders/${orders[1]!.id}`);
  });

  it("sorts by amount, then flips the direction", async () => {
    render(<OrdersListPage />);
    await screen.findByText(orders[0]!.id);
    fireEvent.click(screen.getByText(/^Amount/));
    await waitFor(() => expect(lastFilters()).toMatchObject({ sortBy: "amount", sortOrder: "desc" }));
    fireEvent.click(screen.getByText(/^Amount/));
    await waitFor(() => expect(lastFilters()).toMatchObject({ sortBy: "amount", sortOrder: "asc" }));
  });

  it("pages through results", async () => {
    list.mockResolvedValue(page(orders, 45));
    render(<OrdersListPage />);
    expect(await screen.findByText("Page 1 of 3")).toBeInTheDocument();
    const buttons = screen.getByText("Page 1 of 3").parentElement!.querySelectorAll("button");
    fireEvent.click(buttons[1]!);
    await waitFor(() => expect(lastFilters()).toMatchObject({ page: 2 }));
  });

  it("applies filters passed in the URL (analytics drill-down)", async () => {
    search = new URLSearchParams("status=delivered&city=Delhi");
    render(<OrdersListPage />);
    await waitFor(() => expect(lastFilters()).toMatchObject({ status: "delivered", city: "Delhi" }));
  });

  it("cancels the selected orders with each order's version", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    list.mockResolvedValue(page([orders[0]!]));
    render(<OrdersListPage />);
    fireEvent.click(await screen.findByLabelText(`Select order ${orders[0]!.id}`));
    fireEvent.click(screen.getByText("Cancel Selected"));
    await waitFor(() => expect(act).toHaveBeenCalledWith(orders[0]!.id, { type: "cancel", expectedVersion: 3 }));
  });

  it("offers bulk cancel only when every selected order can be cancelled", async () => {
    render(<OrdersListPage />);
    fireEvent.click(await screen.findByLabelText("Select all orders"));
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.queryByText("Cancel Selected")).not.toBeInTheDocument();
  });

  it("explains an empty filtered result and clears the filters", async () => {
    search = new URLSearchParams("status=rto");
    list.mockResolvedValue(page([]));
    render(<OrdersListPage />);
    expect(await screen.findByText("No orders match your filters.")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Clear filters"));
    await waitFor(() => expect(lastFilters().status).toBeUndefined());
  });
});
