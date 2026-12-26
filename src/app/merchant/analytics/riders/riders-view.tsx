"use client";

import { useCallback, useMemo } from "react";
import { Bike, Medal, Timer, Users } from "lucide-react";
import { api } from "@/lib/api/client";
import { type RiderPerformance } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { BarChart, DonutChart, type BarSeries, type DonutDatum } from "@/components/charts";
import { KpiCard } from "@/components/analytics/kpi-card";
import { AnalyticsSection } from "@/components/analytics/analytics-section";
import { SortableTable, type Column } from "@/components/analytics/sortable-table";
import { ExportButton } from "@/components/analytics/export-button";
import { useAnalyticsContext } from "@/components/analytics/use-analytics-context";
import { exportFilename, exportToCSV } from "@/features/analytics/export";
import { formatDuration, formatNumber, formatPercentage } from "@/lib/format";

const TOP_N = 10;
const numFmt = (v: number) => formatNumber(Math.round(v));
const durFmt = (v: number) => formatDuration(Math.round(v));
const VEHICLE_LABELS: Record<string, string> = { bike: "Bike", scooter: "Scooter", van: "Van" };

export function RidersView() {
  const { params, key } = useAnalyticsContext();
  const riders = useLiveQuery(key && `riders|${key}`, () => api.analytics.riders(params!));
  const m = riders.data;
  const loading = riders.loading && !m;
  const section = { loading: riders.loading, hasData: !!m, error: riders.error, onRetry: riders.retry };

  const top = useMemo(() => (m?.byRider ?? []).filter((r) => r.deliveredCount > 0).slice(0, TOP_N), [m]);
  const topNames = useMemo(() => top.map((r) => r.name), [top]);
  const topSeries = useMemo<BarSeries[]>(
    () => [
      { name: "Delivered", data: top.map((r) => r.deliveredCount), color: "success", stack: "r" },
      { name: "Failed or returned", data: top.map((r) => r.failedCount), color: "destructive", stack: "r" },
    ],
    [top],
  );

  const utilization = useMemo<DonutDatum[]>(
    () =>
      m
        ? [
            { key: "busy", name: "On a delivery", value: m.utilization.busy, color: "chart-1" },
            { key: "available", name: "Available", value: m.utilization.available, color: "success" },
            { key: "offline", name: "Offline", value: m.utilization.offline, color: "muted-foreground" },
          ]
        : [],
    [m],
  );

  const columns = useMemo<Column<RiderPerformance>[]>(
    () => [
      { key: "name", header: "Rider", sortValue: (r) => r.name, render: (r) => <span className="font-medium">{r.name}</span> },
      { key: "vehicle", header: "Vehicle", sortValue: (r) => r.vehicleType, render: (r) => VEHICLE_LABELS[r.vehicleType] ?? r.vehicleType },
      { key: "assigned", header: "Assigned", align: "right", sortValue: (r) => r.assignedCount, render: (r) => numFmt(r.assignedCount) },
      { key: "delivered", header: "Delivered", align: "right", sortValue: (r) => r.deliveredCount, render: (r) => numFmt(r.deliveredCount) },
      { key: "failed", header: "Failed / RTO", align: "right", sortValue: (r) => r.failedCount, render: (r) => numFmt(r.failedCount) },
      {
        key: "avg",
        header: "Avg. time",
        align: "right",
        sortValue: (r) => r.avgMinutes,
        render: (r) => (r.deliveredCount > 0 ? durFmt(r.avgMinutes) : "—"),
      },
      {
        key: "success",
        header: "Success rate",
        align: "right",
        sortValue: (r) => r.successRate,
        render: (r) => (r.deliveredCount + r.failedCount > 0 ? formatPercentage(r.successRate) : "—"),
      },
    ],
    [],
  );

  const exportRiders = useCallback(() => {
    const rows = m?.byRider ?? [];
    exportToCSV(
      ["Rider", "Vehicle", "Assigned", "Delivered", "Failed / RTO", "Avg. delivery minutes", "Success rate (%)"],
      rows.map((r) => [
        r.name,
        VEHICLE_LABELS[r.vehicleType] ?? r.vehicleType,
        r.assignedCount,
        r.deliveredCount,
        r.failedCount,
        r.deliveredCount > 0 ? r.avgMinutes : "",
        r.deliveredCount + r.failedCount > 0 ? r.successRate.toFixed(1) : "",
      ]),
      exportFilename("riders"),
    );
    return rows.length;
  }, [m]);

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Only riders who handled your orders in this period are shown. Rider contact details are not included.
      </p>

      <section aria-label="Rider metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Riders used" icon={Users} loading={loading} format={numFmt}
          value={m?.totalAssignedRiders ?? null} hint="Assigned to at least one order" />
        <KpiCard label="Deliveries per rider" icon={Bike} loading={loading} format={(v) => v.toFixed(1)}
          value={m?.avgDeliveriesPerRider ?? null} hint="Average completed" />
        <KpiCard label="Avg. delivery time" icon={Timer} loading={loading} format={durFmt}
          value={m?.avgDeliveryMinutes ?? null} hint="Across rider-delivered orders" />
        <KpiCard label="Top performer" icon={Medal} loading={loading} format={numFmt}
          value={m ? (m.topPerformer?.deliveredCount ?? 0) : null}
          hint={m?.topPerformer ? `${m.topPerformer.name} · deliveries` : "No completed deliveries yet"} />
      </section>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsSection
          title={`Top ${TOP_N} riders by deliveries`}
          className="lg:col-span-2"
          {...section}
        >
          <BarChart categories={topNames} series={topSeries} ariaLabel="Deliveries by rider" formatValue={numFmt} horizontal />
        </AnalyticsSection>
        <AnalyticsSection title="Rider availability" description="Current status of these riders" {...section}>
          <DonutChart data={utilization} ariaLabel="Current rider availability" formatValue={numFmt} height="h-72" />
        </AnalyticsSection>
      </div>

      <AnalyticsSection
        title="Rider performance"
        skeletonHeight="h-48"
        action={<ExportButton label="Export riders" onExport={exportRiders} disabled={!m || m.byRider.length === 0} />}
        {...section}
      >
        <SortableTable
          rows={m?.byRider ?? []}
          columns={columns}
          rowKey={(r) => r.riderId}
          caption="Performance of riders who handled your orders"
          initialSort={{ key: "delivered", direction: "desc" }}
          pageSize={10}
        />
      </AnalyticsSection>
    </div>
  );
}
