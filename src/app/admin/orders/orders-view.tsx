"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Search, X } from "lucide-react";
import { api, type OrderFilters } from "@/lib/api/client";
import { type Merchant, type Order, type ServiceType, ORDER_STATUSES, SERVICE_CONFIGS } from "@/lib/types";
import { CITIES } from "@/lib/mock/seed/geography";
import { onDataChange } from "@/lib/mock/sync";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { OrdersTable, type OrdersTableColumn } from "@/components/orders/orders-table";
import { orderColumns } from "@/components/orders/order-columns";
import { STATUS_LABELS } from "@/components/analytics/labels";

const SELECT = "h-9 rounded-lg border border-input bg-background px-3 text-sm";

/** Platform-wide order list. Admins get every merchant's orders from the same /api/orders. */
export default function AdminOrdersPage() {
  const params = useSearchParams();
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState(() => params.get("search") ?? "");
  const [status, setStatus] = useState(() => params.get("status") ?? "");
  const [service, setService] = useState(() => params.get("serviceType") ?? "");
  const [city, setCity] = useState(() => params.get("city") ?? "");
  const [merchantId, setMerchantId] = useState(() => params.get("merchantId") ?? "");
  const [dateFrom, setDateFrom] = useState(() => params.get("dateFrom") ?? "");
  const [dateTo, setDateTo] = useState(() => params.get("dateTo") ?? "");
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(20);
  const [sortBy, setSortBy] = useState("createdAt");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");

  useEffect(() => {
    api.merchants.list().then(setMerchants, () => setMerchants([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const filters: OrderFilters = { page, perPage, sortBy, sortOrder };
    if (search) filters.search = search;
    if (status) filters.status = status;
    if (service) filters.serviceType = service as ServiceType;
    if (city) filters.city = city;
    if (merchantId) filters.merchantId = merchantId;
    if (dateFrom) filters.dateFrom = dateFrom;
    if (dateTo) filters.dateTo = dateTo;
    api.orders
      .list(filters)
      .then((res) => {
        if (cancelled) return;
        setOrders(res.items);
        setTotal(res.total);
        setError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load orders.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [page, perPage, search, status, service, city, merchantId, dateFrom, dateTo, sortBy, sortOrder, refreshKey]);

  // Any order changing in any tab refreshes the visible page.
  useEffect(() => onDataChange("order-updated", () => setRefreshKey((k) => k + 1)), []);
  useEffect(() => setPage(1), [search, status, service, city, merchantId, dateFrom, dateTo]);

  const merchantName = new Map(merchants.map((m) => [m.id, m.businessName]));
  const columns: OrdersTableColumn<Order>[] = [
    ...orderColumns<Order>("awb", "city"),
    { id: "merchant", header: "Merchant", className: "text-xs", cell: (o: Order) => merchantName.get(o.merchantId) ?? o.merchantId },
    ...orderColumns<Order>("service", "status", "createdAt"),
  ].map((c) => (c.id === "awb" ? { ...c, primary: true, className: "font-mono text-xs font-medium text-primary" } : c));

  function handleSort(field: string) {
    if (sortBy === field) setSortOrder((p) => (p === "asc" ? "desc" : "asc"));
    else {
      setSortBy(field);
      setSortOrder("desc");
    }
  }

  function clear() {
    setSearch("");
    setStatus("");
    setService("");
    setCity("");
    setMerchantId("");
    setDateFrom("");
    setDateTo("");
  }
  const hasFilters = !!(search || status || service || city || merchantId || dateFrom || dateTo);

  return (
    <PageContainer title="All orders" description={`${total} order${total === 1 ? "" : "s"} across the platform`}>
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
              <Input
                placeholder="Search AWB, order ID or city"
                aria-label="Search orders"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={SELECT} aria-label="Status">
              <option value="">All statuses</option>
              {ORDER_STATUSES.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
            <select value={service} onChange={(e) => setService(e.target.value)} className={SELECT} aria-label="Service">
              <option value="">All services</option>
              {(Object.keys(SERVICE_CONFIGS) as ServiceType[]).map((st) => (
                <option key={st} value={st}>{SERVICE_CONFIGS[st].label}</option>
              ))}
            </select>
            <select value={city} onChange={(e) => setCity(e.target.value)} className={SELECT} aria-label="Delivery city">
              <option value="">All cities</option>
              {CITIES.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
            <select value={merchantId} onChange={(e) => setMerchantId(e.target.value)} className={SELECT} aria-label="Merchant">
              <option value="">All merchants</option>
              {merchants.map((m) => (
                <option key={m.id} value={m.id}>{m.businessName}</option>
              ))}
            </select>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-full sm:w-36" aria-label="From date" />
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-full sm:w-36" aria-label="To date" />
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clear}>
                <X className="mr-1 size-3" aria-hidden /> Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <OrdersTable
        label="All orders"
        rows={orders}
        columns={columns}
        loading={loading}
        error={error}
        onRetry={() => { setLoading(true); setRefreshKey((k) => k + 1); }}
        rowHref={(o) => `/admin/orders/${o.id}`}
        sort={{ by: sortBy, order: sortOrder }}
        onSortChange={handleSort}
        pagination={{
          page,
          totalPages: Math.max(1, Math.ceil(total / perPage)),
          perPage,
          onPageChange: setPage,
          onPerPageChange: (n) => { setPerPage(n); setPage(1); },
        }}
        empty={
          <>
            <p className="text-sm text-muted-foreground">{hasFilters ? "No orders match these filters." : "No orders yet."}</p>
            {hasFilters && <Button variant="ghost" size="sm" className="mt-2" onClick={clear}>Clear filters</Button>}
          </>
        }
      />
    </PageContainer>
  );
}
