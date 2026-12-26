"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity, Bike, Building2, CircleCheck, CircleX, Clock, Package, ShieldAlert, Store, Timer, Truck,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { type ActivityItem, type AdminOverview, type ExceptionItem, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { getPresetRange, type FixedPreset } from "@/features/analytics/filters";
import { formatDuration, formatNumber, formatPercentage } from "@/lib/format";
import { CITIES } from "@/lib/mock/seed/geography";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { KpiCard } from "@/components/analytics/kpi-card";
import { BarChart } from "@/components/charts";
import { SERVICE_SHORT_LABELS } from "@/components/analytics/labels";
import { formatDateTime } from "@/components/orders/order-panels";
import { LiveOpsMap } from "@/components/admin/live-ops-map";
import { SEVERITY_BADGE } from "@/components/admin/severity";
import { cn } from "@/lib/utils";

const SELECT = "h-9 rounded-lg border border-input bg-background px-3 text-sm";
type RangeChoice = FixedPreset | "all";
const RANGES: { value: RangeChoice; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "12m", label: "Last 12 months" },
  { value: "all", label: "All time" },
];

const count = (n: number) => formatNumber(Math.round(n));

/** The platform control tower: every figure comes from /api/admin/*, computed from stored orders. */
export default function AdminDashboard() {
  const [range, setRange] = useState<RangeChoice>("all");
  const [city, setCity] = useState("");
  const [service, setService] = useState<ServiceType | "">("");

  const params = useMemo(() => {
    const p: { dateFrom?: string; dateTo?: string; city?: string; serviceType?: ServiceType } = {};
    if (range !== "all") {
      const r = getPresetRange(range);
      p.dateFrom = r.from.toISOString();
      p.dateTo = r.to.toISOString();
    }
    if (city) p.city = city;
    if (service) p.serviceType = service;
    return p;
  }, [range, city, service]);

  const overview = useLiveQuery<AdminOverview>(`admin-overview-${JSON.stringify(params)}`, () => api.admin.overview(params), [
    "order-updated",
    "rider-updated",
    "demo-reset",
  ]);
  const exceptions = useLiveQuery<ExceptionItem[]>("admin-exceptions", () => api.admin.exceptions(), ["order-updated", "notification-created", "demo-reset"]);
  const activity = useLiveQuery<ActivityItem[]>("admin-activity-recent", () => api.admin.activity({ limit: 8 }), ["audit-created", "order-updated", "demo-reset"]);

  const o = overview.data;
  const loading = overview.loading && !o;
  const k = o?.kpis;
  const openExceptions = (exceptions.data ?? []).filter((e) => !e.acknowledged);

  return (
    <PageContainer title="Control tower" description="The whole Synegrow network, live">
      <div className="flex flex-wrap gap-2">
        <select value={range} onChange={(e) => setRange(e.target.value as RangeChoice)} className={SELECT} aria-label="Date range">
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <select value={city} onChange={(e) => setCity(e.target.value)} className={SELECT} aria-label="City">
          <option value="">All cities</option>
          {CITIES.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
        <select value={service} onChange={(e) => setService(e.target.value as ServiceType | "")} className={SELECT} aria-label="Service">
          <option value="">All services</option>
          {(Object.keys(SERVICE_CONFIGS) as ServiceType[]).map((s) => <option key={s} value={s}>{SERVICE_CONFIGS[s].label}</option>)}
        </select>
      </div>

      {overview.error && !o && (
        <Card>
          <CardContent className="space-y-2 p-6 text-center text-sm">
            <p>{overview.error}</p>
            <Button variant="outline" size="sm" onClick={overview.retry}>Try again</Button>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Total orders" value={k?.totalOrders ?? null} format={count} icon={Package} loading={loading} />
        <KpiCard label="Active orders" value={o?.activeOrders ?? null} format={count} icon={Truck} loading={loading} hint="Confirmed to out for delivery, or failed" />
        <KpiCard label="Delivered" value={k?.deliveredOrders ?? null} format={count} icon={CircleCheck} loading={loading} />
        <KpiCard label="Failed attempts open" value={k?.failedOrders ?? null} format={count} icon={CircleX} loading={loading} hint={k ? `${k.rtoOrders} returned (RTO)` : undefined} />
        <KpiCard label="At risk or late" value={o ? o.atRiskOrders + o.breachedOrders : null} format={count} icon={ShieldAlert} loading={loading} hint={o ? `${o.breachedOrders} past the promise` : undefined} />
        <KpiCard label="Delivery success" value={k?.deliverySuccessRate ?? null} format={(v) => (k && k.resolvedDeliveries === 0 ? "—" : formatPercentage(v))} icon={Activity} loading={loading} />
        <KpiCard label="On time" value={k?.onTimeRate ?? null} format={(v) => (k && k.deliveredOrders === 0 ? "—" : formatPercentage(v))} icon={Timer} loading={loading} />
        <KpiCard label="Avg delivery time" value={k?.avgDeliveryMinutes ?? null} format={(v) => (k && k.deliveredOrders === 0 ? "—" : formatDuration(v))} icon={Clock} loading={loading} />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Fact icon={<Store className="size-4" />} label="Merchants" value={o ? `${o.merchants.active} active` : "…"} sub={o ? `${o.merchants.total} registered` : ""} href="/admin/merchants" />
        <Fact icon={<Bike className="size-4" />} label="Riders" value={o ? `${o.riders.available} available` : "…"} sub={o ? `${o.riders.busy} on a job · ${o.riders.offline} offline` : ""} href="/admin/riders" />
        <Fact icon={<Building2 className="size-4" />} label="Hubs" value={o ? String(o.hubs.total) : "…"} sub={o ? `in ${o.hubs.cities} cities` : ""} href="/admin/hubs" />
        <Fact icon={<ShieldAlert className="size-4" />} label="Open exceptions" value={exceptions.data ? String(openExceptions.length) : "…"} sub="not yet acknowledged" href="/admin/exceptions" />
      </div>

      <LiveOpsMap city={city} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium">Needs attention</CardTitle>
            <Link href="/admin/exceptions" className={buttonVariants({ variant: "ghost", size: "sm" })}>Open queue</Link>
          </CardHeader>
          <CardContent>
            {!exceptions.data ? (
              <p className="text-sm text-muted-foreground">{exceptions.error ?? "Loading…"}</p>
            ) : openExceptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing needs attention right now.</p>
            ) : (
              <ul className="space-y-2">
                {openExceptions.slice(0, 6).map((e) => (
                  <li key={e.orderId} className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5">
                        <Badge variant={SEVERITY_BADGE[e.severity]} className="capitalize">{e.severity}</Badge>
                        <span className="font-medium">{e.title}</span>
                      </p>
                      <p className="truncate text-xs text-muted-foreground">{e.merchantName} · {e.city}</p>
                    </div>
                    <Link href={`/admin/orders/${e.orderId}`} className="shrink-0 font-mono text-xs text-primary hover:underline">{e.awb}</Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-medium">Recent activity</CardTitle>
            <Link href="/admin/activity" className={buttonVariants({ variant: "ghost", size: "sm" })}>All activity</Link>
          </CardHeader>
          <CardContent>
            {!activity.data ? (
              <p className="text-sm text-muted-foreground">{activity.error ?? "Loading…"}</p>
            ) : activity.data.length === 0 ? (
              <p className="text-sm text-muted-foreground">No activity yet.</p>
            ) : (
              <ol className="space-y-2">
                {activity.data.map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium">{a.label}</p>
                      <p className="text-xs text-muted-foreground">{formatDateTime(a.at)} · {a.actorRole}</p>
                    </div>
                    {a.awb && <Link href={`/admin/orders/${a.entityId}`} className="shrink-0 font-mono text-xs text-primary hover:underline">{a.awb}</Link>}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Orders by city</CardTitle>
          </CardHeader>
          <CardContent>
            {o && o.geography.byCity.length > 0 ? (
              <BarChart
                ariaLabel="Orders and deliveries by city"
                categories={o.geography.byCity.map((c) => c.city)}
                series={[
                  { name: "Orders", data: o.geography.byCity.map((c) => c.orderCount), color: "chart-1" },
                  { name: "Delivered", data: o.geography.byCity.map((c) => c.deliveredCount), color: "chart-2" },
                ]}
                horizontal
                height="280px"
                onCategoryClick={(c) => setCity(c)}
              />
            ) : (
              <p className="text-sm text-muted-foreground">{loading ? "Loading…" : "No orders in this range."}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Service performance</CardTitle>
          </CardHeader>
          <CardContent className="relative overflow-x-auto">
            <table className="w-full min-w-[420px] text-sm" aria-label="Service performance">
              <thead>
                <tr className="border-b text-left text-xs text-muted-foreground">
                  <th scope="col" className="pb-2 font-medium">Service</th>
                  <th scope="col" className="pb-2 text-right font-medium">Orders</th>
                  <th scope="col" className="pb-2 text-right font-medium">Success</th>
                  <th scope="col" className="pb-2 text-right font-medium">On time</th>
                  <th scope="col" className="pb-2 text-right font-medium">Avg time</th>
                </tr>
              </thead>
              <tbody>
                {(o?.performance.byServiceType ?? []).map((s) => (
                  <tr key={s.serviceType} className="border-b last:border-0">
                    <td className="py-2">{SERVICE_SHORT_LABELS[s.serviceType]}</td>
                    <td className="py-2 text-right tabular-nums">{s.count}</td>
                    <td className="py-2 text-right tabular-nums">{s.resolvedCount === 0 ? "—" : formatPercentage(s.successRate)}</td>
                    <td className="py-2 text-right tabular-nums">{s.deliveredCount === 0 ? "—" : formatPercentage(s.onTimeRate)}</td>
                    <td className="py-2 text-right tabular-nums">{s.deliveredCount === 0 ? "—" : formatDuration(s.avgMinutes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {o && (
              <table className="mt-4 w-full min-w-[420px] text-sm" aria-label="City delivery performance">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th scope="col" className="pb-2 font-medium">City</th>
                    <th scope="col" className="pb-2 text-right font-medium">Delivered</th>
                    <th scope="col" className="pb-2 text-right font-medium">Success</th>
                    <th scope="col" className="pb-2 text-right font-medium">Avg time</th>
                  </tr>
                </thead>
                <tbody>
                  {o.geography.byCity.map((c) => (
                    <tr key={c.city} className={cn("border-b last:border-0", city === c.city && "bg-muted/40")}>
                      <td className="py-2">{c.city}</td>
                      <td className="py-2 text-right tabular-nums">{c.deliveredCount}</td>
                      <td className="py-2 text-right tabular-nums">{c.resolvedCount === 0 ? "—" : formatPercentage(c.successRate)}</td>
                      <td className="py-2 text-right tabular-nums">{c.deliveredCount === 0 ? "—" : formatDuration(c.avgMinutes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>
      </div>
      {o && <p className="text-[11px] text-muted-foreground">Updated {formatDateTime(o.generatedAt)}. Same metric definitions as merchant analytics.</p>}
    </PageContainer>
  );
}

function Fact({ icon, label, value, sub, href }: { icon: React.ReactNode; label: string; value: string; sub: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <Card className="h-full transition-colors hover:bg-muted/40">
        <CardContent className="space-y-1 p-4">
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span aria-hidden>{icon}</span>{label}</p>
          <p className="font-heading text-lg font-semibold tabular-nums">{value}</p>
          <p className="text-xs text-muted-foreground">{sub}</p>
        </CardContent>
      </Card>
    </Link>
  );
}
