"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Banknote, CircleDollarSign, Clock, IndianRupee, Landmark, Receipt, Undo2, Wallet } from "lucide-react";
import { api } from "@/lib/api/client";
import { SERVICE_CONFIGS, type RevenueBreakdown } from "@/lib/types";
import { useLiveQuery } from "@/hooks/use-live-query";
import { BarChart, DonutChart, LineChart, type BarSeries, type DonutDatum, type LineSeries } from "@/components/charts";
import { KpiCard } from "@/components/analytics/kpi-card";
import { AnalyticsSection } from "@/components/analytics/analytics-section";
import { SortableTable, type Column } from "@/components/analytics/sortable-table";
import { ExportButton } from "@/components/analytics/export-button";
import { exportFilteredOrders } from "@/components/analytics/export-orders";
import { useAnalyticsContext } from "@/components/analytics/use-analytics-context";
import { ordersHref } from "@/components/analytics/drilldown";
import { SERVICE_COLORS, SERVICE_SHORT_LABELS } from "@/components/analytics/labels";
import { exportFilename, exportToCSV } from "@/features/analytics/export";
import {
  formatBucketLabel,
  formatNumber,
  formatPaise,
  formatPaiseCompact,
  formatPercentage,
} from "@/lib/format";

type ServiceRow = RevenueBreakdown["byServiceType"][number] & { share: number };

const numFmt = (v: number) => formatNumber(Math.round(v));
const paiseFmt = (v: number) => formatPaise(v);
const compactFmt = (v: number) => formatPaiseCompact(v);

const COMPONENTS = [
  { key: "basePaise", name: "Base fare", color: "chart-1" },
  { key: "distancePaise", name: "Distance", color: "chart-2" },
  { key: "weightSurchargePaise", name: "Weight surcharge", color: "chart-3" },
  { key: "codFeePaise", name: "COD fee", color: "chart-5" },
  { key: "surgePaise", name: "Surge", color: "warning" },
  { key: "taxPaise", name: "GST", color: "muted-foreground" },
] as const;

export function RevenueView() {
  const router = useRouter();
  const { params, key, filters, merchantId } = useAnalyticsContext();
  const revenue = useLiveQuery(key && `rev|${key}`, () => api.analytics.revenue(params!));
  const series = useLiveQuery(key && `ts|${key}`, () => api.analytics.timeSeries(params!));
  const r = revenue.data;
  const loading = revenue.loading && !r;

  const granularity = series.data?.granularity ?? "week";
  const bucketLabel = useCallback((k: string) => formatBucketLabel(k, granularity), [granularity]);
  const trend = useMemo<LineSeries[]>(
    () =>
      series.data
        ? [
            { name: "Booked charges", data: series.data.charges, color: "chart-1", area: true },
            { name: "Orders placed", data: series.data.orderVolume, color: "chart-3", secondaryAxis: true },
          ]
        : [],
    [series.data],
  );

  const services = useMemo(() => (r?.byServiceType ?? []).filter((s) => s.count > 0), [r]);
  const serviceCategories = useMemo(() => services.map((s) => SERVICE_SHORT_LABELS[s.serviceType]), [services]);
  const serviceSeries = useMemo<BarSeries[]>(
    () => [{ name: "Booked charges", data: services.map((s) => s.chargesPaise), color: "chart-1" }],
    [services],
  );
  const labelToService = useMemo(
    () => new Map(services.map((s) => [SERVICE_SHORT_LABELS[s.serviceType], s.serviceType])),
    [services],
  );
  const openService = useCallback(
    (label: string) => {
      const serviceType = labelToService.get(label);
      if (serviceType) router.push(ordersHref(filters, { serviceType }));
    },
    [router, filters, labelToService],
  );

  const paymentCharges = useMemo<DonutDatum[]>(
    () =>
      r
        ? [
            { key: "prepaid", name: "Prepaid orders", value: r.paymentMode.prepaidChargesPaise, color: "chart-1" },
            { key: "cod", name: "COD orders", value: r.paymentMode.codChargesPaise, color: "chart-3" },
          ]
        : [],
    [r],
  );

  const pricingServices = useMemo(
    () => (r?.pricingByService ?? []).filter((p) => services.some((s) => s.serviceType === p.serviceType)),
    [r, services],
  );
  const pricingCategories = useMemo(
    () => pricingServices.map((p) => SERVICE_SHORT_LABELS[p.serviceType]),
    [pricingServices],
  );
  const pricingSeries = useMemo<BarSeries[]>(
    () =>
      COMPONENTS.map((c) => ({
        name: c.name,
        data: pricingServices.map((p) => p[c.key]),
        color: c.color,
        stack: "price",
      })),
    [pricingServices],
  );

  const rows = useMemo<ServiceRow[]>(
    () =>
      services.map((s) => ({
        ...s,
        share: r && r.bookedChargesPaise > 0 ? (s.chargesPaise / r.bookedChargesPaise) * 100 : 0,
      })),
    [services, r],
  );

  const columns = useMemo<Column<ServiceRow>[]>(
    () => [
      {
        key: "service",
        header: "Service",
        sortValue: (row) => SERVICE_CONFIGS[row.serviceType].label,
        render: (row) => (
          <Link href={ordersHref(filters, { serviceType: row.serviceType })} className="font-medium hover:underline">
            <span
              className="mr-2 inline-block size-2 rounded-full"
              style={{ backgroundColor: `var(--${SERVICE_COLORS[row.serviceType]})` }}
              aria-hidden
            />
            {SERVICE_CONFIGS[row.serviceType].label}
          </Link>
        ),
      },
      { key: "orders", header: "Billable orders", align: "right", sortValue: (row) => row.count, render: (row) => numFmt(row.count) },
      { key: "charges", header: "Booked charges", align: "right", sortValue: (row) => row.chargesPaise, render: (row) => paiseFmt(row.chargesPaise) },
      { key: "avg", header: "Avg. per order", align: "right", sortValue: (row) => row.avgChargePaise, render: (row) => paiseFmt(row.avgChargePaise) },
      { key: "share", header: "Share", align: "right", sortValue: (row) => row.share, render: (row) => formatPercentage(row.share) },
    ],
    [filters],
  );

  const exportSummary = useCallback(() => {
    exportToCSV(
      ["Service", "Billable orders", "Booked charges (INR)", "Avg. per order (INR)", "Share (%)"],
      rows.map((row) => [
        SERVICE_CONFIGS[row.serviceType].label,
        row.count,
        (row.chargesPaise / 100).toFixed(2),
        (row.avgChargePaise / 100).toFixed(2),
        row.share.toFixed(1),
      ]),
      exportFilename("revenue-by-service"),
    );
    return rows.length;
  }, [rows]);

  const cod = r?.codCollection;

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        <strong className="font-medium text-foreground">Booked charges</strong> are the shipping fees billed to you
        (including 18% GST) for orders that were not cancelled.{" "}
        <strong className="font-medium text-foreground">COD amounts</strong> are payments collected from your
        customers on delivery; they are reported separately and never added to charges.
      </p>

      <section aria-label="Shipping charges" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Booked charges" icon={IndianRupee} loading={loading} format={paiseFmt}
          value={r?.bookedChargesPaise ?? null} hint={r ? `${formatNumber(r.billableOrders)} billable orders` : undefined} />
        <KpiCard label="Taxable value" icon={Receipt} loading={loading} format={paiseFmt}
          value={r?.taxableValuePaise ?? null} hint="Charges before GST" />
        <KpiCard label="GST" icon={Landmark} loading={loading} format={paiseFmt}
          value={r?.gstPaise ?? null} hint="18% on shipping charges" />
        <KpiCard label="Avg. order value" icon={CircleDollarSign} loading={loading} format={paiseFmt}
          value={r?.avgChargePaise ?? null} hint="Shipping charge per order" />
      </section>

      <section aria-label="Cash on delivery" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="COD booked" icon={Wallet} loading={loading} format={paiseFmt}
          value={cod?.bookedPaise ?? null} hint={r ? `${formatNumber(r.paymentMode.codCount)} COD orders` : undefined} />
        <KpiCard label="COD collected" icon={Banknote} loading={loading} format={paiseFmt}
          value={cod?.collectedPaise ?? null} hint="Delivered COD orders" />
        <KpiCard label="COD pending" icon={Clock} loading={loading} format={paiseFmt}
          value={cod?.pendingPaise ?? null} hint="COD orders still in transit" />
        <KpiCard label="COD not collected" icon={Undo2} loading={loading} format={paiseFmt}
          value={cod?.notCollectedPaise ?? null} hint="Failed or returned COD orders" />
      </section>

      <AnalyticsSection
        title="Booked charges vs order volume"
        description={`${granularity === "day" ? "Daily" : "Weekly"}, by booking date. Orders on the right axis.`}
        loading={series.loading}
        hasData={!!series.data}
        error={series.error}
        onRetry={series.retry}
        action={
          merchantId && (
            <ExportButton label="Export orders" onExport={() => exportFilteredOrders(merchantId, filters)} />
          )
        }
      >
        <LineChart
          series={trend}
          ariaLabel="Booked charges and orders placed over time"
          formatValue={compactFmt}
          formatSecondaryValue={numFmt}
          formatLabel={bucketLabel}
        />
      </AnalyticsSection>

      <div className="grid gap-4 lg:grid-cols-3">
        <AnalyticsSection
          title="Charges by service"
          description="Select a service to see its orders"
          className="lg:col-span-2"
          loading={revenue.loading}
          hasData={!!r}
          error={revenue.error}
          onRetry={revenue.retry}
        >
          <BarChart
            categories={serviceCategories}
            series={serviceSeries}
            ariaLabel="Booked charges by service"
            formatValue={compactFmt}
            onCategoryClick={openService}
          />
        </AnalyticsSection>
        <AnalyticsSection
          title="Charges by payment mode"
          loading={revenue.loading}
          hasData={!!r}
          error={revenue.error}
          onRetry={revenue.retry}
        >
          <DonutChart data={paymentCharges} ariaLabel="Booked charges by payment mode" formatValue={paiseFmt} height="h-72" />
        </AnalyticsSection>
      </div>

      <AnalyticsSection
        title="Pricing components"
        description="How each service's booked charges break down"
        loading={revenue.loading}
        hasData={!!r}
        error={revenue.error}
        onRetry={revenue.retry}
      >
        <BarChart
          categories={pricingCategories}
          series={pricingSeries}
          ariaLabel="Pricing components by service"
          formatValue={compactFmt}
          horizontal
        />
      </AnalyticsSection>

      <AnalyticsSection
        title="Revenue by service"
        loading={revenue.loading}
        hasData={!!r}
        error={revenue.error}
        onRetry={revenue.retry}
        skeletonHeight="h-48"
        action={<ExportButton label="Export summary" onExport={exportSummary} disabled={rows.length === 0} />}
      >
        <SortableTable
          rows={rows}
          columns={columns}
          rowKey={(row) => row.serviceType}
          caption="Booked charges by service type"
          initialSort={{ key: "charges", direction: "desc" }}
        />
      </AnalyticsSection>
    </div>
  );
}
