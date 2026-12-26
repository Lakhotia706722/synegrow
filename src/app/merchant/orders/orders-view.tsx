"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/lib/api/client";
import { type Order, ORDER_STATUSES, SERVICE_CONFIGS, type ServiceType } from "@/lib/types";
import { CITIES } from "@/lib/mock/seed/geography";
import { type OrderFilters } from "@/lib/api/client";
import { canTransition } from "@/features/orders/state-machine";
import { onDataChange } from "@/lib/mock/sync";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrdersTable, type OrdersTableAction } from "@/components/orders/orders-table";
import { orderColumns } from "@/components/orders/order-columns";
import { useToast } from "@/hooks/use-toast";
import { Plus, Search, X } from "lucide-react";

const COLUMNS = orderColumns<Order>("id", "awb", "city", "service", "status", "amount", "createdAt");

export default function OrdersListPage() {
  const user = useAuthStore((s) => s.user);
  const merchantId = user?.merchantId;
  const params = useSearchParams();
  const { toast } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [refreshKey, setRefreshKey] = useState(0);

  // Initial filters can arrive from analytics drill-down links.
  const [search, setSearch] = useState(() => params.get("search") ?? "");
  const [statusFilter, setStatusFilter] = useState(() => params.get("status") ?? "");
  const [serviceFilter, setServiceFilter] = useState(() => params.get("serviceType") ?? "");
  const [cityFilter, setCityFilter] = useState(() => params.get("city") ?? "");
  const [dateFrom, setDateFrom] = useState(() => params.get("dateFrom") ?? "");
  const [dateTo, setDateTo] = useState(() => params.get("dateTo") ?? "");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    if (!merchantId) return;
    let cancelled = false;
    (async () => {
      try {
        const filters: OrderFilters = {
          merchantId,
          page,
          perPage,
          sortBy,
          sortOrder,
        };
        if (search) filters.search = search;
        if (statusFilter) filters.status = statusFilter;
        if (serviceFilter) filters.serviceType = serviceFilter as ServiceType;
        if (cityFilter) filters.city = cityFilter;
        if (dateFrom) filters.dateFrom = dateFrom;
        if (dateTo) filters.dateTo = dateTo;

        const res = await api.orders.list(filters);
        if (cancelled) return;
        setOrders(res.items);
        setTotal(res.total);
        setError(null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load orders.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [merchantId, page, perPage, search, statusFilter, serviceFilter, cityFilter, dateFrom, dateTo, sortBy, sortOrder, refreshKey]);

  useEffect(() => { setPage(1); }, [search, statusFilter, serviceFilter, cityFilter, dateFrom, dateTo]);

  // A rider or admin changing one of these orders (in any tab) refreshes the list.
  useEffect(() => onDataChange("order-updated", () => setRefreshKey((k) => k + 1)), []);

  const totalPages = Math.ceil(total / perPage);

  async function handleBulkCancel(selectedOrders: Order[]) {
    if (selectedOrders.length === 0 || !selectedOrders.every((o) => canTransition(o.status, "cancelled"))) return;
    const confirmed = window.confirm(`Cancel ${selectedOrders.length} order(s)? This cannot be undone.`);
    if (!confirmed) return;

    let success = 0;
    let fail = 0;
    for (const order of selectedOrders) {
      try {
        await api.orders.act(order.id, { type: "cancel", expectedVersion: order.version ?? 1 });
        success++;
      } catch {
        fail++;
      }
    }

    toast({
      title: "Bulk cancel complete",
      description: `${success} cancelled, ${fail} failed`,
      variant: fail > 0 ? "warning" : "success",
    });

    setSelected(new Set());
    setRefreshKey((k) => k + 1);
  }

  function handleSort(field: string) {
    if (sortBy === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(field);
      setSortOrder("desc");
    }
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("");
    setServiceFilter("");
    setCityFilter("");
    setDateFrom("");
    setDateTo("");
  }

  const hasFilters = search || statusFilter || serviceFilter || cityFilter || dateFrom || dateTo;

  // Shown only when every selected order can still be cancelled; the actions
  // API re-checks the merchant's permission and each order's state anyway.
  const bulkActions: OrdersTableAction<Order>[] = [
    {
      id: "cancel",
      label: "Cancel Selected",
      variant: "destructive",
      isAvailable: (rows) => rows.every((o) => canTransition(o.status, "cancelled")),
      onSelect: (rows) => void handleBulkCancel(rows),
    },
  ];

  return (
    <PageContainer
      title="Orders"
      description={`${total} order${total !== 1 ? "s" : ""}`}
      actions={
        <Link href="/merchant/orders/new">
          <Button size="sm">
            <Plus className="mr-1.5 size-4" />
            New Order
          </Button>
        </Link>
      }
    >
      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search by Order ID, AWB, or city..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            >
              <option value="">All services</option>
              {(Object.keys(SERVICE_CONFIGS) as ServiceType[]).map((st) => (
                <option key={st} value={st}>{SERVICE_CONFIGS[st].label}</option>
              ))}
            </select>
            <select
              value={cityFilter}
              onChange={(e) => setCityFilter(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
              aria-label="Delivery city"
            >
              <option value="">All cities</option>
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-36"
              aria-label="From date"
            />
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-36"
              aria-label="To date"
            />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1 size-3" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <OrdersTable
        label="Orders"
        rows={orders}
        columns={COLUMNS}
        loading={loading}
        error={error}
        onRetry={() => { setLoading(true); setRefreshKey((k) => k + 1); }}
        rowHref={(o) => `/merchant/orders/${o.id}`}
        sort={{ by: sortBy, order: sortOrder }}
        onSortChange={handleSort}
        selection={{ selected, onChange: setSelected }}
        bulkActions={bulkActions}
        pagination={{
          page,
          totalPages,
          perPage,
          onPageChange: setPage,
          onPerPageChange: (n) => { setPerPage(n); setPage(1); },
        }}
        empty={
          <>
            <p className="text-sm text-muted-foreground">
              {hasFilters ? "No orders match your filters." : "No orders yet."}
            </p>
            {hasFilters && (
              <Button variant="ghost" size="sm" className="mt-2" onClick={clearFilters}>
                Clear filters
              </Button>
            )}
          </>
        }
      />
    </PageContainer>
  );
}
