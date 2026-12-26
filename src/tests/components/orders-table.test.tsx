import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { type Order } from "@/lib/types";
import { makeOrder } from "../fixtures/analytics-orders";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace: vi.fn() }) }));

const { OrdersTable } = await import("@/components/orders/orders-table");
const { orderColumns } = await import("@/components/orders/order-columns");

let rows: Order[];
beforeEach(() => {
  push.mockReset();
  rows = [
    makeOrder({ status: "created" }),
    makeOrder({ status: "delivered", city: "Delhi" }),
    makeOrder({ status: "inTransit" }),
  ];
});

const cols = orderColumns<Order>("id", "city", "status", "amount");

describe("OrdersTable columns", () => {
  it("renders only the configured columns, in order", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} />);
    const headers = screen.getAllByRole("columnheader").map((h) => h.textContent?.trim());
    expect(headers).toEqual(["Order ID", "City", "Status", "Amount"]);
    expect(screen.queryByText("AWB")).not.toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Orders" })).toBeInTheDocument();
  });
});

describe("OrdersTable sorting", () => {
  it("sortable headers are buttons that report their sort key; the active one has aria-sort", () => {
    const onSortChange = vi.fn();
    render(<OrdersTable label="Orders" rows={rows} columns={cols} sort={{ by: "amount", order: "asc" }} onSortChange={onSortChange} />);
    fireEvent.click(screen.getByRole("button", { name: /Order ID/ }));
    expect(onSortChange).toHaveBeenCalledWith("id");
    const amount = screen.getByRole("columnheader", { name: /Amount/ });
    expect(amount).toHaveAttribute("aria-sort", "ascending");
    expect(amount).toHaveTextContent("↑");
    expect(screen.getByRole("columnheader", { name: /Order ID/ })).toHaveAttribute("aria-sort", "none");
    // City has no sortKey: plain text, no button, no aria-sort.
    expect(within(screen.getByRole("columnheader", { name: "City" })).queryByRole("button")).toBeNull();
    expect(screen.getByRole("columnheader", { name: "City" })).not.toHaveAttribute("aria-sort");
  });
});

describe("OrdersTable pagination", () => {
  const pagination = (over: Partial<{ page: number; totalPages: number }> = {}) => ({
    page: 1,
    totalPages: 3,
    perPage: 20,
    onPageChange: vi.fn(),
    onPerPageChange: vi.fn(),
    ...over,
  });

  it("moves between pages and changes page size", () => {
    const p = pagination();
    render(<OrdersTable label="Orders" rows={rows} columns={cols} pagination={p} />);
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(p.onPageChange).toHaveBeenCalledWith(2);
    fireEvent.change(screen.getByLabelText("Rows per page"), { target: { value: "50" } });
    expect(p.onPerPageChange).toHaveBeenCalledWith(50);
  });

  it("disables Next on the last page and hides pagination for a single page", () => {
    const { rerender } = render(<OrdersTable label="Orders" rows={rows} columns={cols} pagination={pagination({ page: 3 })} />);
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    rerender(<OrdersTable label="Orders" rows={rows} columns={cols} pagination={pagination({ totalPages: 1 })} />);
    expect(screen.queryByText(/Page 1 of/)).not.toBeInTheDocument();
  });
});

describe("OrdersTable states", () => {
  it("loading shows skeletons and no rows", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} loading />);
    expect(screen.getByLabelText("Loading orders")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("error shows the message and a working retry", () => {
    const onRetry = vi.fn();
    render(<OrdersTable label="Orders" rows={rows} columns={cols} error="Server unavailable" onRetry={onRetry} pagination={{ page: 1, totalPages: 3, perPage: 20, onPageChange: vi.fn() }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Server unavailable");
    fireEvent.click(screen.getByRole("button", { name: /Try again/ }));
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Page 1 of/)).not.toBeInTheDocument();
  });

  it("error without onRetry renders no dead retry button", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} error="Failed" />);
    expect(screen.queryByRole("button", { name: /Try again/ })).not.toBeInTheDocument();
  });

  it("empty shows the page's empty content", () => {
    render(<OrdersTable label="Orders" rows={[]} columns={cols} empty={<p>No orders yet.</p>} />);
    expect(screen.getByText("No orders yet.")).toBeInTheDocument();
  });
});

describe("OrdersTable selection and actions", () => {
  it("renders no checkboxes unless selection is configured", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} />);
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("only selectable rows get a checkbox, and select-all picks only those", () => {
    const onChange = vi.fn();
    render(
      <OrdersTable
        label="Orders"
        rows={rows}
        columns={cols}
        selection={{ selected: new Set(), onChange, isSelectable: (o) => o.status !== "delivered" }}
      />,
    );
    expect(screen.queryByLabelText(`Select order ${rows[1]!.id}`)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Select all orders"));
    expect([...(onChange.mock.calls[0]![0] as Set<string>)]).toEqual([rows[0]!.id, rows[2]!.id]);
  });

  it("bulk actions appear only when they apply to every selected row", () => {
    const onSelect = vi.fn();
    const action = { id: "cancel", label: "Cancel Selected", isAvailable: (r: Order[]) => r.every((o) => o.status === "created"), onSelect };
    const { rerender } = render(
      <OrdersTable label="Orders" rows={rows} columns={cols} selection={{ selected: new Set([rows[0]!.id, rows[1]!.id]), onChange: vi.fn() }} bulkActions={[action]} />,
    );
    expect(screen.getByText("2 selected")).toBeInTheDocument();
    expect(screen.queryByText("Cancel Selected")).not.toBeInTheDocument();
    rerender(<OrdersTable label="Orders" rows={rows} columns={cols} selection={{ selected: new Set([rows[0]!.id]), onChange: vi.fn() }} bulkActions={[action]} />);
    fireEvent.click(screen.getByText("Cancel Selected"));
    expect(onSelect).toHaveBeenCalledWith([rows[0]]);
  });

  it("row actions show only where available, and don't open the row", () => {
    const onSelect = vi.fn();
    render(
      <OrdersTable
        label="Orders"
        rows={rows}
        columns={cols}
        rowHref={(o) => `/admin/orders/${o.id}`}
        rowActions={[{ id: "inspect", label: "Reassign", isAvailable: ([o]) => o?.status === "inTransit", onSelect }]}
      />,
    );
    const buttons = screen.getAllByRole("button", { name: "Reassign" });
    expect(buttons).toHaveLength(1);
    fireEvent.click(buttons[0]!);
    expect(onSelect).toHaveBeenCalledWith([rows[2]]);
    expect(push).not.toHaveBeenCalled();
  });
});

describe("OrdersTable navigation", () => {
  it("rows open on click; the primary cell is a real link for keyboard users", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} rowHref={(o) => `/merchant/orders/${o.id}`} selection={{ selected: new Set(), onChange: vi.fn() }} />);
    const link = screen.getByRole("link", { name: rows[0]!.id });
    expect(link).toHaveAttribute("href", `/merchant/orders/${rows[0]!.id}`);
    fireEvent.click(screen.getByText("Delhi"));
    expect(push).toHaveBeenCalledWith(`/merchant/orders/${rows[1]!.id}`);
    push.mockReset();
    fireEvent.click(screen.getByLabelText(`Select order ${rows[0]!.id}`));
    expect(push).not.toHaveBeenCalled();
  });

  it("without rowHref, rows are not clickable and no links are rendered", () => {
    render(<OrdersTable label="Orders" rows={rows} columns={cols} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    fireEvent.click(screen.getByText("Delhi"));
    expect(push).not.toHaveBeenCalled();
  });
});
