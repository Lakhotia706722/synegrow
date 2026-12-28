"use client";

import { useCallback, useMemo } from "react";
import { type TimeSeriesPoint } from "@/lib/types";
import { ChartContainer } from "./chart-container";
import { areaGradient, axisBase, paletteColor, tooltipBase, type ChartColorToken, type ChartTheme } from "./chart-theme";

export interface LineSeries {
  name: string;
  data: TimeSeriesPoint[];
  color?: ChartColorToken;
  area?: boolean;
  /** Plot against the right-hand axis (formatted with formatSecondaryValue). */
  secondaryAxis?: boolean;
}

interface LineChartProps {
  series: LineSeries[];
  ariaLabel: string;
  height?: string;
  className?: string;
  formatValue?: (value: number) => string;
  formatSecondaryValue?: (value: number) => string;
  formatLabel?: (timestamp: string) => string;
}

const identity = (n: number) => String(n);
const raw = (s: string) => s;

export function LineChart({
  series,
  ariaLabel,
  height,
  className,
  formatValue = identity,
  formatSecondaryValue = formatValue,
  formatLabel = raw,
}: LineChartProps) {
  const hasSecondary = series.some((s) => s.secondaryAxis);
  const fmtFor = useCallback(
    (s: LineSeries) => (s.secondaryAxis ? formatSecondaryValue : formatValue),
    [formatValue, formatSecondaryValue],
  );
  const timestamps = useMemo(
    () => [...new Set(series.flatMap((s) => s.data.map((d) => d.timestamp)))].sort(),
    [series],
  );
  const empty = timestamps.length === 0 || series.every((s) => s.data.every((d) => d.value === 0));

  const buildOption = useCallback(
    (theme: ChartTheme) => ({
      color: theme.palette,
      tooltip: {
        trigger: "axis",
        ...tooltipBase(theme),
        formatter: (params: Array<{ seriesIndex: number; seriesName: string; value: number; marker: string; axisValue: string }>) => {
          const head = params[0] ? formatLabel(params[0].axisValue) : "";
          const rows = params.map((p) => {
            const s = series[p.seriesIndex];
            return `${p.marker} ${p.seriesName}: ${s ? fmtFor(s)(p.value) : p.value}`;
          });
          return [head, ...rows].join("<br/>");
        },
      },
      legend: { show: series.length > 1, bottom: 0, textStyle: { color: theme.mutedText } },
      grid: { left: 8, right: hasSecondary ? 8 : 16, top: 16, bottom: series.length > 1 ? 36 : 8, containLabel: true },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: timestamps,
        ...axisBase(theme),
        splitLine: { show: false },
        axisLabel: { ...axisBase(theme).axisLabel, formatter: formatLabel, hideOverlap: true },
      },
      yAxis: [
        {
          type: "value",
          ...axisBase(theme),
          axisLine: { show: false },
          axisLabel: { ...axisBase(theme).axisLabel, formatter: formatValue },
        },
        ...(hasSecondary
          ? [
              {
                type: "value",
                ...axisBase(theme),
                axisLine: { show: false },
                splitLine: { show: false },
                axisLabel: { ...axisBase(theme).axisLabel, formatter: formatSecondaryValue },
              },
            ]
          : []),
      ],
      series: series.map((s, i) => {
        const color = paletteColor(theme, i, s.color);
        const byTs = new Map(s.data.map((d) => [d.timestamp, d.value]));
        return {
          name: s.name,
          type: "line",
          yAxisIndex: s.secondaryAxis ? 1 : 0,
          smooth: true,
          showSymbol: timestamps.length <= 31,
          symbolSize: 5,
          lineStyle: { width: 2, color },
          itemStyle: { color },
          areaStyle: s.area ? { color: areaGradient(color) } : undefined,
          data: timestamps.map((t) => byTs.get(t) ?? 0),
        };
      }),
    }),
    [series, timestamps, formatValue, formatSecondaryValue, formatLabel, hasSecondary, fmtFor],
  );

  const summary = useMemo(
    () =>
      series
        .map((s) => {
          const fmt = fmtFor(s);
          const total = s.data.reduce((acc, d) => acc + d.value, 0);
          const peak = s.data.reduce<TimeSeriesPoint | null>((best, d) => (!best || d.value > best.value ? d : best), null);
          return peak
            ? `${s.name}: total ${fmt(total)} over ${s.data.length} periods; peak ${fmt(peak.value)} in ${formatLabel(peak.timestamp)}.`
            : `${s.name}: no data.`;
        })
        .join(" "),
    [series, fmtFor, formatLabel],
  );

  return (
    <ChartContainer
      buildOption={buildOption}
      ariaLabel={ariaLabel}
      summary={summary}
      height={height}
      className={className}
      empty={empty}
    />
  );
}
