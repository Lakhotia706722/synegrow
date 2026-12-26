"use client";

import { useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Hourglass,
  IndianRupee,
  Package,
  Receipt,
  Target,
  Timer,
  Truck,
  XCircle,
} from "lucide-react";
import { api } from "@/lib/api/client";
import { SERVICE_CONFIGS, type OrderStatus } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { LineChart, DonutChart, type DonutDatum, type LineSeries } from "@/components/charts";
import { KpiCard } from "@/components/analytics/kpi-card";
import { AnalyticsSection } from "@/components/analytics/analytics-section";
import { useAnalyticsContext } from "@/components/analytics/use-analytics-context";
import { ordersHref } from "@/components/analytics/drilldown";
import {
  OUTCOME_META,
  SERVICE_COLORS,
  SERVICE_SHORT_LABELS,
  outcomeOf,
  type OutcomeKey,
} from "@/components/analytics/labels";
import { formatBucketLabel, formatDuration, formatNumber, formatPaise, formatPercentage } from "@/lib/format";

const OUTCOME_ORDER: OutcomeKey[] = ["delivered", "inProgress", "failed", "rto", "cancelled"];
const pctFmt = (v: number) => formatPercentage(v);
const numFmt = (v: number) => formatNumber(Math.round(v));
const durFmt = (v: number) => formatDuration(Math.round(v));
const paiseFmt = (v: number) => formatPaise(v);

export function OverviewView() {
  const router = useRouter();
  const { params, key, filters } = useAnalyticsContext();

  const kpis = useLiveQuery(key && `kpis|${key}`, () => api.analytics.kpis(params!));
  const series = useLiveQuery(key && `ts|${key}`, () => api.analytics.timeSeries(params!));
  const perf = useLiveQuery(key && `perf|${key}`, () => api.analytics.deliveryPerformance(params!));
  const revenue = useLiveQuery(key && `rev|${key}`, () => api.analytics.revenue(params!));

  const k = kpis.data;
  const c = k?.comparisons;
  const loadingKpis = kpis.loading && !k;

  const trend = useMemo<LineSeries[]>(
    () =>
      series.data
        ? [
            { name: "Orders placed", data: series.data.orderVolume, color: "chart-1", area: true },
            { name: "Delivered", data: series.data.deliveries, color: "success" },
          ]
        : [],
    [series.data],
  );
  const granularity = series.data?.granularity ?? "week";
  const bucketLabel = useCallback((key: string) => formatBucketLabel(key, granularity), [granularity]);

  const serviceMix = useMemo<DonutDatum[]>(
    () =>
      (perf.data?.byServiceType ?? [])
        .filter((s) => s.count > 0)
        .map((s) => ({
          key: s.serviceType,
          name: SERVICE_SHORT_LABELS[s.serviceType],
          value: s.count,
          color: SERVICE_COLORS[s.serviceType],
        })),
    [perf.data],
  );

  const outcomes = useMemo<DonutDatum[]>(() => {
    const totals = new Map<OutcomeKey, number>();
    for (const s of k?.statusBreakdown ?? []) {
      const o = outcomeOf(s.status);
      totals.set(o, (totals.get(o) ?? 0) + s.count);
    }
    return OUTCOME_ORDER.filter((o) => (totals.get(o) ?? 0) > 0).map((o) => ({
      key: o,
      name: OUTCOME_META[o].label,
      value: totals.get(o) ?? 0,
      color: OUTCOME_META[o].color,
    }));
  }, [k]);

  const paymentMix = useMemo<DonutDatum[]>(() => {
    const pm = revenue.data?.paymentMode;
    if (!pm) return [];
    return [
      { key: "prepaid", name: "Prepaid", value: pm.prepaidCount, color: "chart-1" },
      { key: "cod", name: "Cash on delivery", value: pm.codCount, color: "chart-3" },
    ];
  }, [revenue.data]);

  const openService = useCallback(
    (d: DonutDatum) => router.push(ordersHref(filters, { serviceType: d.key as keyof typeof SERVICE_CONFIGS })),
    [router, filters],
  );
  const openOutcome = useCallback(
    (d: DonutDatum) => {
      // "In progress" spans several statuses, so it opens the unfiltered list for the period.
      const status = d.key === "inProgress" ? undefined : (d.key as OrderStatus);
      router.push(ordersHref(filters, { status }));
    },
    [router, filters],
  );

  return (
    <div className="space-y-4">
      {kpis.error && !k && (
        <p className="text-sm text-destructive" role="alert">
          Could not load KPIs: {kpis.error}{" "}
          <button type="button" className="underline" onClick={kpis.retry}>Retry</button>
        </p>
      )}

      <section aria-label="Key metrics" className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <KpiCard label="Total orders" icon={Package} value={k?.totalOrders ?? null} format={numFmt}
          loading={loadingKpis} delta={c?.totalOrders} hint="Placed in this period" />
        <KpiCard label="Total deliveries" icon={Truck} value={k?.resolvedDeliveries ?? null} format={numFmt}
          loading={loadingKpis} hint="Delivered + failed + RTO" />
        <KpiCard label="Delivered" icon={CheckCircle2} value={k?.deliveredOrders ?? null} format={numFmt}
          loading={loadingKpis} delta={c?.deliveredOrders} />
        <KpiCard label="Pending" icon={Hourglass} value={k?.pendingOrders ?? null} format={numFmt}
          loading={loadingKpis} hint="Not yet delivered" />
        <KpiCard label="Failed deliveries" icon={XCircle} value={k?.failedOrders ?? null} format={numFmt}
          loading={loadingKpis} hint={k ? `${formatNumber(k.rtoOrders)} returned to origin` : undefined} />
        <KpiCard label="Delivery success rate" icon={Target} value={k?.deliverySuccessRate ?? null} format={pctFmt}
          loading={loadingKpis} delta={c?.deliverySuccessRate} deltaMode="points" hint="Delivered ÷ total deliveries" />
        <KpiCard label="Avg. delivery time" icon={Timer} value={k?.avgDeliveryMinutes ?? null} format={durFmt}
          loading={loadingKpis} delta={c?.avgDeliveryMinutes} lowerIsBetter hint="Booking to delivery" />
        <KpiCard label="On-time delivery" icon={Clock} value={k?.onTimeRate ?? null} format={pctFmt}
          loading={loadingKpis} delta={c?.onTimeRate} deltaMode="points" hint="Within the service's target time" />
        <KpiCard label="Booked charges" icon={IndianRupee} value={k?.bookedChargesPaise ?? null} format={paiseFmt}
          loading={loadingKpis} delta={c?.bookedChargesPaise} hint="Shipping incl. GST, excl. cancelled" />
        <KpiCard label="Avg. order value" icon={Receipt} value={k?.avgChargePaise ?? null} format={paiseFmt}
          loading={loadingKpis} delta={c?.avgChargePaise} hint="Shipping charge per order" />
      </section>

      {filters.compare && !c && k && (
        <p className="text-xs text-muted-foreground">Comparison needs a bounded date range.</p>
      )}

      <AnalyticsSection
        title="Orders and deliveries"
        description={granularity === "day" ? "Daily, by booking date" : "Weekly, by booking date"}
        loading={series.loading}
        hasData={!!series.data}
        error={series.error}
        onRetry={series.retry}
      >
        <LineChart
          series={trend}
          ariaLabel="Orders placed and delivered over time"
          formatValue={numFmt}
          formatLabel={bucketLabel}
        />
      </AnalyticsSection>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsSection
          title="Service mix"
          description="Select a slice to see those orders"
          loading={perf.loading}
          hasData={!!perf.data}
          error={perf.error}
          onRetry={perf.retry}
          skeletonHeight="h-64"
        >
          <DonutChart data={serviceMix} ariaLabel="Orders by service type" formatValue={numFmt} onSliceClick={openService} />
        </AnalyticsSection>
        <AnalyticsSection
          title="Order outcomes"
          description="Select a slice to see those orders"
          loading={kpis.loading}
          hasData={!!k}
          error={kpis.error}
          onRetry={kpis.retry}
          skeletonHeight="h-64"
        >
          <DonutChart data={outcomes} ariaLabel="Orders by outcome" formatValue={numFmt} onSliceClick={openOutcome} />
        </AnalyticsSection>
        <AnalyticsSection
          title="Payment mode"
          description="Excludes cancelled orders"
          loading={revenue.loading}
          hasData={!!revenue.data}
          error={revenue.error}
          onRetry={revenue.retry}
          skeletonHeight="h-64"
        >
          <DonutChart data={paymentMix} ariaLabel="Orders by payment mode" formatValue={numFmt} />
        </AnalyticsSection>
      </div>
    </div>
  );
}
