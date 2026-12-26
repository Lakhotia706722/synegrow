import { type Order } from "@/lib/types";
import { formatPaise } from "@/lib/format";
import { OrderStatusBadge, ServiceBadge } from "./order-badges";
import { type OrdersTableColumn } from "./orders-table";

/** Order shapes the shared columns can show (full orders and role-scoped views). */
type OrderRow = Pick<Order, "id" | "awb" | "deliveryAddress" | "serviceType" | "status" | "pricing" | "createdAt">;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Standard order columns. Pages pick the ones they need, in the order they
 * want, so merchant and admin lists label and format orders identically.
 */
export const ORDER_COLUMNS = {
  id: {
    id: "id",
    header: "Order ID",
    sortKey: "id",
    primary: true,
    className: "font-medium text-primary",
    cell: (o) => o.id,
  },
  awb: {
    id: "awb",
    header: "AWB",
    className: "font-mono text-xs text-muted-foreground",
    cell: (o) => o.awb,
  },
  city: {
    id: "city",
    header: "City",
    className: "text-xs",
    cell: (o) => o.deliveryAddress.city,
  },
  service: {
    id: "service",
    header: "Service",
    cell: (o) => <ServiceBadge serviceType={o.serviceType} />,
  },
  status: {
    id: "status",
    header: "Status",
    cell: (o) => <OrderStatusBadge status={o.status} />,
  },
  amount: {
    id: "amount",
    header: "Amount",
    sortKey: "amount",
    align: "right",
    className: "tabular-nums",
    cell: (o) => formatPaise(o.pricing.totalPaise),
  },
  createdAt: {
    id: "createdAt",
    header: "Created",
    sortKey: "createdAt",
    className: "text-xs text-muted-foreground",
    cell: (o) => formatDate(o.createdAt),
  },
} satisfies Record<string, OrdersTableColumn<OrderRow>>;

export function orderColumns<T extends OrderRow>(...keys: (keyof typeof ORDER_COLUMNS)[]): OrdersTableColumn<T>[] {
  return keys.map((k) => ORDER_COLUMNS[k] as OrdersTableColumn<T>);
}
