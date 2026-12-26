"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Ban, Clock, RotateCcw, Target, Timer, TrendingDown, XCircle } from "lucide-react";
import { api } from "@/lib/api/client";
import { SERVICE_CONFIGS, type ServicePerformance } from "@/lib/types";
import { pickGranularity } from "@/features/analytics/filters";
import { useLiveQuery } from "@/hooks/use-live-query";
import { BarChart, DonutChart, type BarSeries, type DonutDatum } from "@/components/charts";
import { KpiCard } from "@/components/analytics/kpi-card";
import { AnalyticsSection } from "@/components/analytics/analytics-section";
import { SortableTable, type Column } from "@/components/analytics/sortable-table";
import { useAnalyticsContext } from "@/components/analytics/use-analytics-context";
import { ordersHref } from "@/components/analytics/drilldown";
import { SERVICE_SHORT_LABELS } from "@/components/analytics/labels";
import { formatBucketLabel, formatDuration, formatNumber, formatPercentage } from "@/lib/format";

const pctFmt = (v: number) => formatPercentage(v);
const numFmt = (v: number) => formatNumber(Math.round(v));
const durFmt = (v: number) => formatDuration(Math.round(v));

export function PerformanceView() {
  const router = useRouter();
  const { params, key, filters } = useAnalyticsContext();
  const perf = useLiveQuery(key && `perf|${key}`, () => api.analytics.deliveryPerformance(params!));
  const p = perf.data;
  const loading = perf.loading && !p;

  const onTime = useMemo<DonutDatum[]>(
    () =>
      p
        ? [
            { key: "onTime", name: "On time", value: p.onTimeCount, color: "success" },
            { key: "delayed", name: "Delayed", value: p.delayedCount, color: "warning" },
          ]
        : [],
    [p],
  );

  const granularity = pickGranularity(filters.dateFrom, filters.dateTo);

  const trendCategories = useMemo(
    () => (p?.statusTrend ?? []).map((t) => formatBucketLabel(t.timestamp, granularity)),
    [p, granularity],
  );
  const trendSeries = useMemo<BarSeries[]>(() => {
    const t = p?.statusTrend ?? [];
    return [
      { name: "Delivered", data: t.map((x) => x.delivered), color: "success", stack: "outcome" },
      { name: "Failed", data: t.map((x) => x.failed), color: "destructive", stack: "outcome" },
      { name: "Returned (RTO)", data: t.map((x) => x.rto), color: "chart-3", stack: "outcome" },
      { name: "Cancelled", data: t.map((x) => x.cancelled), color: "muted-foreground", stack: "outcome" },
    ];
  }, [p]);

  const servicesWithData = useMemo(() => (p?.byServiceType ?? []).filter((s) => s.count > 0), [p]);
  const timeCategories = useMemo(
    () => servicesWithData.map((s) => SERVICE_SHORT_LABELS[s.serviceType]),
    [servicesWithData],
  );
  const timeSeries = useMemo<BarSeries[]>(
    () => [
      { name: "Actual average", data: servicesWithData.map((s) => s.avgMinutes), color: "chart-1" },
      {
        name: "Target",
        data: servicesWithData.map((s) => SERVICE_CONFIGS[s.serviceType].estimatedMinutes),
        color: "muted-foreground",
      },
    ],
    [servicesWithData],
  );

  const labelToService = useMemo(
    () => new Map(servicesWithData.map((s) => [SERVICE_SHORT_LABELS[s.serviceType], s.serviceType])),
    [servicesWithData],
  );
  const openService = useCallback(
    (label: string) => {
      const serviceType = labelToService.get(label);
      if (serviceType) router.push(ordersHref(filters, { serviceType }));
    },
    [router, filters, labelToService],
  );

  const columns = useMemo<Column<ServicePerformance>[]>(
    () => [
      {
        key: "service",
        header: "Service",
        sortValue: (r) => SERVICE_CONFIGS[r.serviceType].label,
        render: (r) => (
          <Link href={ordersHref(filters, { serviceType: r.serviceType })} className="font-medium hover:underline">
            {SERVICE_CONFIGS[r.serviceType].label}
          </Link>
        ),
      },
      { key: "orders", header: "Orders", align: "right", sortValue: (r) => r.count, render: (r) => numFmt(r.count) },
      { key: "delivered", header: "Delivered", align: "right", sortValue: (r) => r.deliveredCount, render: (r) => numFmt(r.deliveredCount) },
      {
        key: "avg",
        header: "Avg. time",
        align: "right",
        sortValue: (r) => r.avgMinutes,
        render: (r) => (r.deliveredCount > 0 ? durFmt(r.avgMinutes) : "—"),
      },
      {
        key: "target",
        header: "Target",
        align: "right",
        render: (r) => durFmt(SERVICE_CONFIGS[r.serviceType].estimatedMinutes),
      },
      {
        key: "success",
        header: "Success rate",
        align: "right",
        sortValue: (r) => r.successRate,
        render: (r) => (r.resolvedCount > 0 ? pctFmt(r.successRate) : "—"),
      },
      {
        key: "ontime",
        header: "On time",
        align: "right",
        sortValue: (r) => r.onTimeRate,
        render: (r) => (r.deliveredCount > 0 ? pctFmt(r.onTimeRate) : "—"),
      },
    ],
    [filters],
  );

  return (
    <div className="space-y-4">
      <section aria-label="Delivery performance metrics" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <KpiCard label="On-time deliveries" icon={Clock} loading={loading} format={pctFmt}
          value={p ? (p.deliveredCount > 0 ? (p.onTimeCount / p.deliveredCount) * 100 : 0) : null}
          hint={p ? `${formatNumber(p.onTimeCount)} of ${formatNumber(p.deliveredCount)} delivered` : undefined} />
        <KpiCard label="Delayed deliveries" icon={TrendingDown} loading={loading} format={numFmt}
          value={p?.delayedCount ?? null} hint="Delivered after target time" />
        <KpiCard label="Avg. delivery time" icon={Timer} loading={loading} format={durFmt}
          value={p?.avgDeliveryMinutes ?? null} hint="Booking to delivery" />
        <KpiCard label="Success rate" icon={Target} loading={loading} format={pctFmt}
          value={p?.successRate ?? null} hint="Delivered ÷ resolved" />
        <KpiCard label="Failure rate" icon={XCircle} loading={loading} format={pctFmt}
          value={p?.failureRate ?? null} hint="Failed ÷ resolved" />
        <KpiCard label="RTO rate" icon={RotateCcw} loading={loading} format={pctFmt}
          value={p?.rtoRate ?? null} hint="Returned ÷ resolved" />
        <KpiCard label="Cancellation rate" icon={Ban} loading={loading} format={pctFmt}
          value={p?.cancellationRate ?? null} hint="Cancelled ÷ all orders" />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsSection
          title="Outcomes over time"
          description={`${granularity === "day" ? "Daily" : "Weekly"}, by booking date`}
          className="lg:col-span-2"
          loading={perf.loading}
          hasData={!!p}
          error={perf.error}
          onRetry={perf.retry}
        >
          <BarChart categories={trendCategories} series={trendSeries} ariaLabel="Delivery outcomes over time" formatValue={numFmt} />
        </AnalyticsSection>
        <AnalyticsSection
          title="On time vs delayed"
          description="Delivered orders only"
          loading={perf.loading}
          hasData={!!p}
          error={perf.error}
          onRetry={perf.retry}
        >
          <DonutChart data={onTime} ariaLabel="On-time versus delayed deliveries" formatValue={numFmt} height="h-72" />
        </AnalyticsSection>
      </div>

      <AnalyticsSection
        title="Delivery time by service"
        description="Average actual time against each service's target. Select a service to see its orders."
        loading={perf.loading}
        hasData={!!p}
        error={perf.error}
        onRetry={perf.retry}
      >
        <BarChart
          categories={timeCategories}
          series={timeSeries}
          ariaLabel="Average delivery time versus target by service"
          formatValue={durFmt}
          onCategoryClick={openService}
        />
      </AnalyticsSection>

      <AnalyticsSection
        title="Service comparison"
        loading={perf.loading}
        hasData={!!p}
        error={perf.error}
        onRetry={perf.retry}
        skeletonHeight="h-48"
      >
        <SortableTable
          rows={servicesWithData}
          columns={columns}
          rowKey={(r) => r.serviceType}
          caption="Delivery performance by service type"
          initialSort={{ key: "orders", direction: "desc" }}
        />
      </AnalyticsSection>
    </div>
  );
}
