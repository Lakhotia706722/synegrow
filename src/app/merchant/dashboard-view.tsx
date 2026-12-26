"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/lib/api/client";
import { onDataChange } from "@/lib/mock/sync";
import { type AnalyticsSummary, type Order, SERVICE_CONFIGS } from "@/lib/types";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { Package, Truck, Clock, IndianRupee, Plus, Upload, Search } from "lucide-react";
import { formatPaise } from "@/lib/format";

const STATUS_COLORS: Record<string, string> = {
  created: "bg-muted text-muted-foreground",
  confirmed: "bg-blue-500/10 text-blue-500",
  assigned: "bg-indigo-500/10 text-indigo-500",
  pickedUp: "bg-purple-500/10 text-purple-500",
  inTransit: "bg-amber-500/10 text-amber-500",
  outForDelivery: "bg-orange-500/10 text-orange-500",
  delivered: "bg-success/10 text-success",
  cancelled: "bg-muted text-muted-foreground",
  rto: "bg-danger/10 text-danger",
  failed: "bg-danger/10 text-danger",
};

export default function MerchantDashboard() {
  const user = useAuthStore((s) => s.user);
  const merchantId = user?.merchantId;

  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  // Orders created, delivered or failed in any tab update the dashboard.
  useEffect(() => onDataChange("order-updated", () => setRefreshKey((k) => k + 1)), []);

  useEffect(() => {
    if (!merchantId) return;
    let cancelled = false;
    (async () => {
      try {
        const [summary, ordersRes, allRes] = await Promise.all([
          api.analytics.summary({ merchantId }),
          api.orders.list({ merchantId, perPage: 5, sortBy: "createdAt", sortOrder: "desc" }),
          api.orders.list({ merchantId, perPage: 200 }),
        ]);
        if (cancelled) return;
        setAnalytics(summary);
        setRecentOrders(ordersRes.items);
        setAllOrders(allRes.items);
      } catch {
        // ignore fetch errors in demo
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [merchantId, refreshKey]);

  const activeStatuses = new Set(["assigned", "pickedUp", "inTransit", "outForDelivery"]);
  const activeShipments = allOrders.filter((o) => activeStatuses.has(o.status)).length;

  const serviceBreakdown = (["instant", "sameDay", "nextDay", "onDemand"] as const).map((st) => ({
    type: st,
    label: SERVICE_CONFIGS[st].label,
    count: allOrders.filter((o) => o.serviceType === st).length,
  }));


  if (loading) return <DashboardSkeleton />;

  return (
    <PageContainer
      title={`Welcome, ${user?.name?.split(" ")[0] ?? "Merchant"}`}
      description="Your logistics command center"
    >
      {/* KPI Cards */}
      <Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KPICard
            label="Total Orders"
            value={analytics?.totalOrders ?? 0}
            icon={Package}
            color="text-primary"
          />
          <KPICard
            label="Active Shipments"
            value={activeShipments}
            icon={Truck}
            color="text-success"
          />
          <KPICard
            label="Avg. Delivery Time"
            value={analytics?.avgDeliveryMinutes ?? 0}
            suffix=" min"
            icon={Clock}
            color="text-warning"
          />
          <KPICard
            label="Booked charges"
            value={analytics?.revenueTodayPaise ?? 0}
            formatter={formatPaise}
            icon={IndianRupee}
            color="text-primary"
          />
        </div>
      </Reveal>

      {/* Quick Actions */}
      <Reveal>
        <div className="flex flex-wrap gap-3">
          <Link href="/merchant/orders/new">
            <Button size="sm">
              <Plus className="mr-1.5 size-4" />
              New Order
            </Button>
          </Link>
          <Link href="/merchant/orders/import">
            <Button variant="outline" size="sm">
              <Upload className="mr-1.5 size-4" />
              Bulk Import
            </Button>
          </Link>
          <Link href="/merchant/orders">
            <Button variant="outline" size="sm">
              <Search className="mr-1.5 size-4" />
              Search Orders
            </Button>
          </Link>
        </div>
      </Reveal>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Recent Orders */}
        <Reveal className="lg:col-span-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium">Recent Orders</CardTitle>
              <Link href="/merchant/orders">
                <Button variant="ghost" size="sm" className="text-xs">View All</Button>
              </Link>
            </CardHeader>
            <CardContent>
              {recentOrders.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No orders yet. Create your first order to get started.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-xs text-muted-foreground">
                        <th className="pb-2 pr-3 font-medium">Order</th>
                        <th className="pb-2 pr-3 font-medium">AWB</th>
                        <th className="pb-2 pr-3 font-medium">Status</th>
                        <th className="pb-2 pr-3 font-medium">Service</th>
                        <th className="pb-2 pr-3 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentOrders.map((order) => (
                        <tr key={order.id} className="border-b last:border-0">
                          <td className="py-2.5 pr-3">
                            <Link
                              href={`/merchant/orders/${order.id}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {order.id}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3 font-mono text-xs text-muted-foreground">
                            {order.awb}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${STATUS_COLORS[order.status] ?? ""}`}
                            >
                              {order.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 text-xs">
                            {SERVICE_CONFIGS[order.serviceType].label}
                          </td>
                          <td className="py-2.5 text-right tabular-nums">
                            {formatPaise(order.pricing.totalPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </Reveal>

        {/* Right column: Service Breakdown + Performance */}
        <div className="space-y-4">
          <Reveal>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Service Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {serviceBreakdown.map((s) => (
                  <div key={s.type} className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{s.label}</span>
                    <span className="text-sm font-medium tabular-nums">{s.count}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </Reveal>

          <Reveal>
            <Card>
              <CardHeader>
                <CardTitle className="text-sm font-medium">Performance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">On-Time Rate</span>
                  <span className="text-sm font-medium tabular-nums">
                    {analytics && analytics.deliveredOrders > 0 ? `${Math.round(analytics.onTimeRate * 100)}%` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Delivery success</span>
                  <span className="text-sm font-medium tabular-nums">
                    {analytics && analytics.resolvedDeliveries > 0 ? `${Math.round(analytics.deliverySuccessRate)}%` : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground">Delivered / Total</span>
                  <span className="text-sm font-medium tabular-nums">
                    {analytics ? `${analytics.deliveredOrders} / ${analytics.totalOrders}` : "—"}
                  </span>
                </div>
              </CardContent>
            </Card>
          </Reveal>
        </div>
      </div>
    </PageContainer>
  );
}

function KPICard({
  label,
  value,
  suffix,
  formatter,
  icon: Icon,
  color,
}: {
  label: string;
  value: number;
  suffix?: string;
  formatter?: (v: number) => string;
  icon: typeof Package;
  color: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <Icon className={`size-4 ${color}`} />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold font-heading tabular-nums">
          {formatter ? (
            formatter(value)
          ) : (
            <>
              <CountUp to={value} duration={1000} />
              {suffix}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <PageContainer title="Dashboard" description="Loading...">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <CardContent className="py-12">
          <Skeleton className="mx-auto h-4 w-48" />
        </CardContent>
      </Card>
    </PageContainer>
  );
}
