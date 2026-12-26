import { api } from "@/lib/api/client";
import { type AnalyticsFilters, type Order } from "@/lib/types";
import { applyFilters } from "@/features/analytics/filters";
import { ORDER_EXPORT_HEADERS, exportFilename, exportToCSV, ordersToCSVRows } from "@/features/analytics/export";

const EXPORT_LIMIT = 5000;

/**
 * Exports the merchant's orders for the exact analytics slice. Orders are fetched through the
 * normal orders API (merchant-scoped) and then narrowed with the same filter function the
 * analytics endpoints use, so the file matches the figures on screen.
 */
export async function exportFilteredOrders(merchantId: string, filters: AnalyticsFilters): Promise<number> {
  const page = await api.orders.list({ merchantId, perPage: EXPORT_LIMIT, sortBy: "createdAt", sortOrder: "desc" });
  const orders: Order[] = applyFilters(page.items, filters);
  if (orders.length > 0) {
    exportToCSV(ORDER_EXPORT_HEADERS, ordersToCSVRows(orders), exportFilename("orders"));
  }
  return orders.length;
}
