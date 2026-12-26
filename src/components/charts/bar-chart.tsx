"use client";

import { useCallback, useMemo } from "react";
import { ChartContainer } from "./chart-container";
import { axisBase, paletteColor, tooltipBase, type ChartColorToken, type ChartTheme } from "./chart-theme";

export interface BarSeries {
  name: string;
  data: number[];
  color?: ChartColorToken;
  stack?: string;
}

interface BarChartProps {
  categories: string[];
  series: BarSeries[];
  ariaLabel: string;
  horizontal?: boolean;
  height?: string;
  className?: string;
  formatValue?: (value: number) => string;
  /** Receives the clicked category label. */
  onCategoryClick?: (category: string) => void;
}

const identity = (n: number) => String(n);

export function BarChart({
  categories,
  series,
  ariaLabel,
  horizontal = false,
  height,
  className,
  formatValue = identity,
  onCategoryClick,
}: BarChartProps) {
  const empty = categories.length === 0 || series.every((s) => s.data.every((v) => v === 0));

  const buildOption = useCallback(
    (theme: ChartTheme) => {
      const categoryAxis = {
        type: "category",
        data: categories,
        ...axisBase(theme),
        splitLine: { show: false },
        axisLabel: { ...axisBase(theme).axisLabel, hideOverlap: true },
        inverse: horizontal,
      };
      const valueAxis = {
        type: "value",
        ...axisBase(theme),
        axisLine: { show: false },
        axisLabel: { ...axisBase(theme).axisLabel, formatter: formatValue },
      };
      return {
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          ...tooltipBase(theme),
          valueFormatter: (v: number) => formatValue(v),
        },
        legend: { show: series.length > 1, bottom: 0, textStyle: { color: theme.mutedText } },
        grid: { left: 8, right: 16, top: 16, bottom: series.length > 1 ? 36 : 8, containLabel: true },
        xAxis: horizontal ? valueAxis : categoryAxis,
        yAxis: horizontal ? categoryAxis : valueAxis,
        series: series.map((s, i) => {
          const color = paletteColor(theme, i, s.color);
          const radius = horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0];
          return {
            name: s.name,
            type: "bar",
            stack: s.stack,
            barMaxWidth: 32,
            cursor: onCategoryClick ? "pointer" : "default",
            itemStyle: { color, borderRadius: s.stack ? 0 : radius },
            data: s.data,
          };
        }),
      };
    },
    [categories, series, horizontal, formatValue, onCategoryClick],
  );

  const summary = useMemo(() => {
    const rows = categories.map(
      (c, i) => `${c}: ${series.map((s) => `${s.name} ${formatValue(s.data[i] ?? 0)}`).join(", ")}`,
    );
    return rows.join("; ") + ".";
  }, [categories, series, formatValue]);

  const handleClick = useCallback(
    (p: { name: string }) => onCategoryClick?.(p.name),
    [onCategoryClick],
  );

  return (
    <ChartContainer
      buildOption={buildOption}
      ariaLabel={ariaLabel}
      summary={summary}
      height={height}
      className={className}
      empty={empty}
      onDataClick={onCategoryClick ? handleClick : undefined}
    />
  );
}
