"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api/client";
import { type AdminMerchantRow, type Order, type PaginatedResponse } from "@/lib/types";
import { formatPaise } from "@/lib/format";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/motion/skeleton";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { OrderStatusBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { formatDateTime } from "@/components/orders/order-panels";

const pct = (v: number, n: number) => (n === 0 ? "—" : `${v}%`);

/** Read-only merchant directory with platform figures per merchant. */
export default function AdminMerchantsPage() {
  const q = useLiveQuery<AdminMerchantRow[]>("admin-merchants", () => api.admin.merchants(), ["order-updated", "merchant-updated", "demo-reset"]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<AdminMerchantRow | null>(null);
  const recent = useLiveQuery<PaginatedResponse<Order>>(
    open ? `admin-merchant-orders-${open.id}` : null,
    () => api.orders.list({ merchantId: open!.id, perPage: 10, sortBy: "createdAt", sortOrder: "desc" }),
  );

  const rows = (q.data ?? []).filter(
    (m) => !search || m.businessName.toLowerCase().includes(search.toLowerCase()) || m.city.toLowerCase().includes(search.toLowerCase()),
  );

  return (
    <PageContainer title="Merchants" description="Read-only: registered businesses and how their deliveries are going">
      <Input placeholder="Search business or city" aria-label="Search merchants" value={search} onChange={(e) => setSearch(e.target.value)} className="sm:w-72" />
      {q.loading && !q.data ? (
        <Skeleton className="h-80 w-full" />
      ) : q.error && !q.data ? (
        <Card><CardContent className="space-y-2 p-6 text-center text-sm"><p>{q.error}</p><Button variant="outline" size="sm" onClick={q.retry}>Try again</Button></CardContent></Card>
      ) : (
        <Card>
          <CardContent className="relative overflow-x-auto p-0">
            <table className="w-full min-w-[820px] text-sm" aria-label="Merchants">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="p-3 font-medium">Business</th>
                  <th scope="col" className="p-3 font-medium">Status</th>
                  <th scope="col" className="p-3 text-right font-medium">Orders</th>
                  <th scope="col" className="p-3 text-right font-medium">Active</th>
                  <th scope="col" className="p-3 text-right font-medium">Success</th>
                  <th scope="col" className="p-3 text-right font-medium">On time</th>
                  <th scope="col" className="p-3 text-right font-medium">Booked charges</th>
                  <th scope="col" className="p-3 text-right font-medium">Open exceptions</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">No merchants match.</td></tr>}
                {rows.map((m) => (
                  <tr key={m.id} className="border-b last:border-0">
                    <td className="p-3">
                      <button type="button" onClick={() => setOpen(m)} className="text-left font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50 rounded">
                        {m.businessName}
                      </button>
                      <p className="text-xs text-muted-foreground">{m.category} · {m.city} · {m.plan}</p>
                    </td>
                    <td className="p-3"><Badge variant={m.status === "active" ? "success" : "outline"}>{m.status}</Badge></td>
                    <td className="p-3 text-right tabular-nums">{m.totalOrders}</td>
                    <td className="p-3 text-right tabular-nums">{m.activeOrders}</td>
                    <td className="p-3 text-right tabular-nums">{pct(m.deliverySuccessRate, m.totalOrders)}</td>
                    <td className="p-3 text-right tabular-nums">{pct(m.onTimeRate, m.deliveredOrders)}</td>
                    <td className="p-3 text-right tabular-nums">{formatPaise(m.bookedChargesPaise)}</td>
                    <td className="p-3 text-right tabular-nums">
                      {m.openExceptions > 0 ? <Badge variant="warning">{m.openExceptions}</Badge> : "0"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      <Sheet open={!!open} onOpenChange={(next) => !next && setOpen(null)}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{open.businessName}</SheetTitle>
                <SheetDescription>{open.contactName} · {open.category} · joined {formatDateTime(open.createdAt)}</SheetDescription>
              </SheetHeader>
              <div className="space-y-4 px-4 pb-6 text-sm">
                <div className="grid grid-cols-2 gap-2">
                  <Fact label="Orders" value={String(open.totalOrders)} />
                  <Fact label="Delivered" value={String(open.deliveredOrders)} />
                  <Fact label="Success rate" value={pct(open.deliverySuccessRate, open.totalOrders)} />
                  <Fact label="On time" value={pct(open.onTimeRate, open.deliveredOrders)} />
                </div>
                <div className="space-y-2">
                  <p className="font-medium">Recent orders</p>
                  {!recent.data ? (
                    <p className="text-muted-foreground">{recent.error ?? "Loading…"}</p>
                  ) : recent.data.items.length === 0 ? (
                    <p className="text-muted-foreground">No orders yet.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {recent.data.items.map((o) => (
                        <li key={o.id} className="flex items-center justify-between gap-2">
                          <Link href={`/admin/orders/${o.id}`} className="font-mono text-xs text-primary hover:underline">{o.awb}</Link>
                          <OrderStatusBadge status={o.status} label={STATUS_LABELS[o.status]} />
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <Link href={`/admin/orders?merchantId=${open.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
                  All orders from {open.businessName}
                </Link>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </PageContainer>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-heading text-lg font-semibold tabular-nums">{value}</p>
    </div>
  );
}
