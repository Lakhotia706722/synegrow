"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Award, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api/client";
import { type CityMetrics, type HubMetrics, type PincodeMetrics } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { BarChart, type BarSeries } from "@/components/charts";
import { Card, CardContent } from "@/components/ui/card";
import { AnalyticsSection } from "@/components/analytics/analytics-section";
import { SortableTable, type Column } from "@/components/analytics/sortable-table";
import { ExportButton } from "@/components/analytics/export-button";
import { useAnalyticsContext } from "@/components/analytics/use-analytics-context";
import { ordersHref } from "@/components/analytics/drilldown";
import { exportFilename, exportToCSV } from "@/features/analytics/export";
import { formatDuration, formatNumber, formatPaise, formatPercentage } from "@/lib/format";

/** Below this many resolved deliveries a success rate is too noisy to rank. */
const MIN_RANKING_SAMPLE = 3;

const numFmt = (v: number) => formatNumber(Math.round(v));
const pctFmt = (v: number) => formatPercentage(v);
const rate = (resolved: number, value: number) => (resolved > 0 ? pctFmt(value) : "—");
const avg = (delivered: number, minutes: number) => (delivered > 0 ? formatDuration(minutes) : "—");

export function GeographicView() {
  const router = useRouter();
  const { params, key, filters } = useAnalyticsContext();
  const geo = useLiveQuery(key && `geo|${key}`, () => api.analytics.geographic(params!));
  const g = geo.data;
  const section = { loading: geo.loading, hasData: !!g, error: geo.error, onRetry: geo.retry };

  const cities = useMemo(() => g?.byCity ?? [], [g]);
  const cityNames = useMemo(() => cities.map((c) => c.city), [cities]);
  const volumeSeries = useMemo<BarSeries[]>(
    () => [
      { name: "Delivered", data: cities.map((c) => c.deliveredCount), color: "success", stack: "v" },
      { name: "Other orders", data: cities.map((c) => c.orderCount - c.deliveredCount), color: "chart-1", stack: "v" },
    ],
    [cities],
  );

  const rankable = useMemo(() => cities.filter((c) => c.resolvedCount >= MIN_RANKING_SAMPLE), [cities]);
  const rateNames = useMemo(() => rankable.map((c) => c.city), [rankable]);
  const rateSeries = useMemo<BarSeries[]>(
    () => [{ name: "Success rate", data: rankable.map((c) => c.successRate), color: "chart-2" }],
    [rankable],
  );
  const best = useMemo(
    () => [...rankable].sort((a, b) => b.successRate - a.successRate || b.resolvedCount - a.resolvedCount)[0],
    [rankable],
  );
  const worst = useMemo(
    () => [...rankable].sort((a, b) => a.successRate - b.successRate || b.resolvedCount - a.resolvedCount)[0],
    [rankable],
  );

  const openCity = useCallback((city: string) => router.push(ordersHref(filters, { city })), [router, filters]);

  const cityColumns = useMemo<Column<CityMetrics>[]>(
    () => [
      {
        key: "city",
        header: "City",
        sortValue: (r) => r.city,
        render: (r) => (
          <Link href={ordersHref(filters, { city: r.city })} className="font-medium hover:underline">{r.city}</Link>
        ),
      },
      { key: "orders", header: "Orders", align: "right", sortValue: (r) => r.orderCount, render: (r) => numFmt(r.orderCount) },
      { key: "delivered", header: "Delivered", align: "right", sortValue: (r) => r.deliveredCount, render: (r) => numFmt(r.deliveredCount) },
      { key: "success", header: "Success rate", align: "right", sortValue: (r) => r.successRate, render: (r) => rate(r.resolvedCount, r.successRate) },
      { key: "avg", header: "Avg. time", align: "right", sortValue: (r) => r.avgMinutes, render: (r) => avg(r.deliveredCount, r.avgMinutes) },
      { key: "charges", header: "Booked charges", align: "right", sortValue: (r) => r.chargesPaise, render: (r) => formatPaise(r.chargesPaise) },
    ],
    [filters],
  );

  const hubColumns = useMemo<Column<HubMetrics>[]>(
    () => [
      { key: "hub", header: "Hub", sortValue: (r) => r.hubName, render: (r) => <span className="font-medium">{r.hubName}</span> },
      { key: "city", header: "City", sortValue: (r) => r.city, render: (r) => r.city },
      { key: "orders", header: "Orders", align: "right", sortValue: (r) => r.orderCount, render: (r) => numFmt(r.orderCount) },
      { key: "delivered", header: "Delivered", align: "right", sortValue: (r) => r.deliveredCount, render: (r) => numFmt(r.deliveredCount) },
      { key: "success", header: "Success rate", align: "right", sortValue: (r) => r.successRate, render: (r) => rate(r.resolvedCount, r.successRate) },
      { key: "avg", header: "Avg. time", align: "right", sortValue: (r) => r.avgMinutes, render: (r) => avg(r.deliveredCount, r.avgMinutes) },
    ],
    [],
  );

  const pinColumns = useMemo<Column<PincodeMetrics>[]>(
    () => [
      { key: "pin", header: "PIN code", sortValue: (r) => r.pinCode, render: (r) => <span className="font-medium">{r.pinCode}</span> },
      { key: "city", header: "City", sortValue: (r) => r.city, render: (r) => r.city },
      { key: "orders", header: "Orders", align: "right", sortValue: (r) => r.orderCount, render: (r) => numFmt(r.orderCount) },
      { key: "delivered", header: "Delivered", align: "right", sortValue: (r) => r.deliveredCount, render: (r) => numFmt(r.deliveredCount) },
    ],
    [],
  );

  const exportCities = useCallback(() => {
    exportToCSV(
      ["City", "Orders", "Delivered", "Resolved deliveries", "Success rate (%)", "Avg. delivery minutes", "Booked charges (INR)"],
      cities.map((c) => [
        c.city,
        c.orderCount,
        c.deliveredCount,
        c.resolvedCount,
        c.resolvedCount > 0 ? c.successRate.toFixed(1) : "",
        c.deliveredCount > 0 ? c.avgMinutes : "",
        (c.chargesPaise / 100).toFixed(2),
      ]),
      exportFilename("cities"),
    );
    return cities.length;
  }, [cities]);

  return (
    <div className="space-y-4">
      {(best || worst) && best !== worst && (
        <div className="grid gap-3 sm:grid-cols-2">
          {best && (
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <Award className="size-5 shrink-0 text-success" aria-hidden />
                <p className="text-sm">
                  <span className="text-muted-foreground">Best success rate: </span>
                  <span className="font-medium">{best.city}</span>{" "}
                  <span className="tabular-nums">{pctFmt(best.successRate)}</span>
                  <span className="text-muted-foreground"> across {formatNumber(best.resolvedCount)} deliveries</span>
                </p>
              </CardContent>
            </Card>
          )}
          {worst && (
            <Card size="sm">
              <CardContent className="flex items-center gap-3">
                <AlertTriangle className="size-5 shrink-0 text-warning" aria-hidden />
                <p className="text-sm">
                  <span className="text-muted-foreground">Needs attention: </span>
                  <span className="font-medium">{worst.city}</span>{" "}
                  <span className="tabular-nums">{pctFmt(worst.successRate)}</span>
                  <span className="text-muted-foreground"> across {formatNumber(worst.resolvedCount)} deliveries</span>
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <AnalyticsSection title="Orders by delivery city" description="Select a city to see its orders" {...section}>
          <BarChart
            categories={cityNames}
            series={volumeSeries}
            ariaLabel="Orders by delivery city"
            formatValue={numFmt}
            horizontal
            onCategoryClick={openCity}
          />
        </AnalyticsSection>
        <AnalyticsSection
          title="Success rate by city"
          description={`Cities with at least ${MIN_RANKING_SAMPLE} resolved deliveries`}
          {...section}
        >
          <BarChart
            categories={rateNames}
            series={rateSeries}
            ariaLabel="Delivery success rate by city"
            formatValue={pctFmt}
            horizontal
            onCategoryClick={openCity}
          />
        </AnalyticsSection>
      </div>

      <AnalyticsSection
        title="City rankings"
        skeletonHeight="h-48"
        action={<ExportButton label="Export cities" onExport={exportCities} disabled={cities.length === 0} />}
        {...section}
      >
        <SortableTable
          rows={cities}
          columns={cityColumns}
          rowKey={(r) => r.city}
          caption="Delivery performance by city"
          initialSort={{ key: "orders", direction: "desc" }}
        />
      </AnalyticsSection>

      <div className="grid gap-4 xl:grid-cols-3">
        <AnalyticsSection
          title="Hub performance"
          description="Delivery hub serving each destination PIN code"
          className="xl:col-span-2"
          skeletonHeight="h-48"
          {...section}
        >
          <SortableTable
            rows={g?.byHub ?? []}
            columns={hubColumns}
            rowKey={(r) => r.hubId}
            caption="Delivery performance by hub"
            initialSort={{ key: "orders", direction: "desc" }}
            pageSize={8}
          />
        </AnalyticsSection>
        <AnalyticsSection title="Top PIN codes" description="Most frequent delivery destinations" skeletonHeight="h-48" {...section}>
          <SortableTable
            rows={g?.topPincodes ?? []}
            columns={pinColumns}
            rowKey={(r) => r.pinCode}
            caption="Top delivery PIN codes"
            initialSort={{ key: "orders", direction: "desc" }}
          />
        </AnalyticsSection>
      </div>
    </div>
  );
}
