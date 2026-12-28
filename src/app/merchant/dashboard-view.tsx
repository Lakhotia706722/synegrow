"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuthStore } from "@/stores/auth";
import { api } from "@/lib/api/client";
import { onDataChange } from "@/lib/mock/sync";
import { type AnalyticsSummary, type Order, SERVICE_CONFIGS } from "@/lib/types";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OrderStatusBadge } from "@/components/orders/order-badges";
import { ProgressRing, RoutePath, TIER_TONES } from "@/components/visuals";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { CountUp } from "@/components/motion/count-up";
import { Reveal } from "@/components/motion/reveal";
import { Package, Truck, Clock, IndianRupee, Plus, Upload, Search, ArrowUpRight } from "lucide-react";
import { formatPaise } from "@/lib/format";

/** KPI card tints: icon tile, glow and accent bar per metric. */
const KPI_TONES = {
  indigo: { text: "text-primary", surface: "bg-surface-indigo", bar: "from-primary to-violet" },
  success: { text: "text-success", surface: "bg-surface-success", bar: "from-success to-accent" },
  warning: { text: "text-warning-ink", surface: "bg-surface-warning", bar: "from-warning to-danger" },
  violet: { text: "text-violet", surface: "bg-surface-violet", bar: "from-violet to-electric" },
} as const;

type KpiTone = keyof typeof KPI_TONES;

const QUICK_ACTIONS = [
  { href: "/merchant/orders/new", label: "New Order", hint: "Book a single shipment", icon: Plus, tone: "bg-brand-gradient text-primary-foreground border-transparent" },
  { href: "/merchant/orders/import", label: "Bulk Import", hint: "Upload a CSV of orders", icon: Upload, tone: "bg-surface-lime text-foreground border-accent/30" },
  { href: "/merchant/orders", label: "Search Orders", hint: "Find and filter shipments", icon: Search, tone: "bg-surface-electric text-foreground border-electric/25" },
] as const;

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

  const totalForShare = Math.max(1, allOrders.length);

  return (
    <PageContainer
      title={`Welcome, ${user?.name?.split(" ")[0] ?? "Merchant"}`}
      description="Your logistics command center"
    >
      {/* Welcome banner with quick actions */}
      <Reveal>
        <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-surface-indigo via-card to-surface-violet p-5 sm:p-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-grid opacity-50 [mask-image:linear-gradient(to_left,black,transparent_70%)]" />
          <RoutePath
            variant="wave"
            highlight="end"
            className="pointer-events-none absolute -right-6 top-1/2 hidden h-32 w-80 -translate-y-1/2 opacity-60 lg:block"
          />
          <div className="relative">
            <p className="text-xs font-medium uppercase tracking-widest text-primary">Today</p>
            <p className="mt-1 font-heading text-lg font-semibold sm:text-xl">
              <span className="text-brand-gradient tabular-nums">{activeShipments}</span>{" "}
              {activeShipments === 1 ? "shipment" : "shipments"} on the road
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
              {QUICK_ACTIONS.map((a) => (
                <Link
                  key={a.href}
                  href={a.href}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium shadow-sm hover-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    a.tone,
                  )}
                >
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-background/25 backdrop-blur-sm">
                    <a.icon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block">{a.label}</span>
                    <span className="block truncate text-[11px] font-normal opacity-75">{a.hint}</span>
                  </span>
                  <ArrowUpRight aria-hidden="true" className="size-4 opacity-60 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </Reveal>

      {/* KPI Cards */}
      <Reveal>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KPICard label="Total Orders" value={analytics?.totalOrders ?? 0} icon={Package} tone="indigo" />
          <KPICard label="Active Shipments" value={activeShipments} icon={Truck} tone="success" />
          <KPICard
            label="Avg. Delivery Time"
            value={analytics?.avgDeliveryMinutes ?? 0}
            suffix=" min"
            icon={Clock}
            tone="warning"
          />
          <KPICard
            label="Booked charges"
            value={analytics?.revenueTodayPaise ?? 0}
            formatter={formatPaise}
            icon={IndianRupee}
            tone="violet"
          />
        </div>
      </Reveal>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Recent Orders */}
        <Reveal className="lg:col-span-2">
          <Card className="h-full">
            <CardHeader className="flex flex-row items-center justify-between border-b border-border/60">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <span aria-hidden="true" className="h-4 w-1 rounded-full bg-brand-gradient" />
                Recent Orders
              </CardTitle>
              <Link href="/merchant/orders">
                <Button variant="ghost" size="sm" className="text-xs">View All</Button>
              </Link>
            </CardHeader>
            <CardContent>
              {recentOrders.length === 0 ? (
                <div className="flex flex-col items-center gap-3 py-8 text-center">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-surface-indigo text-primary">
                    <Package className="size-5" />
                  </span>
                  <p className="text-sm text-muted-foreground">
                    No orders yet. Create your first order to get started.
                  </p>
                </div>
              ) : (
                <div className="relative overflow-x-auto">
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
                        <tr key={order.id} className="border-b transition-colors duration-150 last:border-0 hover:bg-surface-indigo">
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
                            <OrderStatusBadge status={order.status} />
                          </td>
                          <td className="py-2.5 pr-3 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span aria-hidden="true" className={cn("size-1.5 rounded-full", TIER_TONES[order.serviceType].solid)} />
                              {SERVICE_CONFIGS[order.serviceType].label}
                            </span>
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
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-accent to-success" />
                  Service Breakdown
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {serviceBreakdown.map((s) => (
                  <div key={s.type} className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <span aria-hidden="true" className={cn("size-2 rounded-full", TIER_TONES[s.type].solid)} />
                        {s.label}
                      </span>
                      <span className="text-sm font-medium tabular-nums">{s.count}</span>
                    </div>
                    <div aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn("h-full origin-left rounded-full transition-transform duration-700 ease-out motion-reduce:transition-none", TIER_TONES[s.type].solid)}
                        style={{ transform: `scaleX(${s.count / totalForShare})` }}
                      />
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </Reveal>

          <Reveal>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm font-medium">
                  <span aria-hidden="true" className="h-4 w-1 rounded-full bg-gradient-to-b from-success to-electric" />
                  Performance
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <ProgressRing
                    value={analytics && analytics.deliveredOrders > 0 ? analytics.onTimeRate * 100 : null}
                    label="On-Time Rate"
                    ringClassName="text-success"
                  />
                  <ProgressRing
                    value={analytics && analytics.resolvedDeliveries > 0 ? analytics.deliverySuccessRate : null}
                    label="Delivery success"
                    ringClassName="text-primary"
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2">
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
  tone,
}: {
  label: string;
  value: number;
  suffix?: string;
  formatter?: (v: number) => string;
  icon: typeof Package;
  tone: KpiTone;
}) {
  const t = KPI_TONES[tone];
  return (
    <Card className="group relative overflow-hidden hover-lift">
      <div aria-hidden="true" className={cn("pointer-events-none absolute -top-10 -right-10 size-32 rounded-full opacity-80", t.surface)} />
      <div aria-hidden="true" className={cn("absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r", t.bar)} />
      <CardHeader className="relative flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground">{label}</CardTitle>
        <span className={cn("flex size-9 items-center justify-center rounded-xl border border-current/15 bg-background/60 transition-transform duration-200 group-hover:scale-110 motion-reduce:transform-none", t.text)}>
          <Icon className="size-4" />
        </span>
      </CardHeader>
      <CardContent className="relative">
        <div className="text-2xl font-bold font-heading tabular-nums">
          <CountUp to={value} duration={1.2} format={formatter} suffix={suffix} />
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <PageContainer title="Dashboard" description="Loading...">
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="size-9 rounded-xl" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="space-y-3 py-6">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardContent className="space-y-3 py-6">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-5 w-full" />
            ))}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
