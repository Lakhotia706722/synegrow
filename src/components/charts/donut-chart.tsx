"use client";

import { useCallback, useMemo } from "react";
import { ChartContainer } from "./chart-container";
import { paletteColor, tooltipBase, type ChartColorToken, type ChartTheme } from "./chart-theme";

export interface DonutDatum {
  /** Stable identifier passed to click handlers (e.g. a status or service key). */
  key: string;
  name: string;
  value: number;
  color?: ChartColorToken;
}

interface DonutChartProps {
  data: DonutDatum[];
  ariaLabel: string;
  height?: string;
  className?: string;
  formatValue?: (value: number) => string;
  onSliceClick?: (datum: DonutDatum) => void;
}

const identity = (n: number) => String(n);

export function DonutChart({
  data,
  ariaLabel,
  height = "h-64",
  className,
  formatValue = identity,
  onSliceClick,
}: DonutChartProps) {
  const total = data.reduce((acc, d) => acc + d.value, 0);
  const empty = total === 0;

  const buildOption = useCallback(
    (theme: ChartTheme) => ({
      tooltip: {
        trigger: "item",
        ...tooltipBase(theme),
        formatter: (p: { name: string; value: number; percent: number; marker: string }) =>
          `${p.marker} ${p.name}<br/>${formatValue(p.value)} (${p.percent}%)`,
      },
      legend: {
        type: "scroll",
        bottom: 0,
        icon: "circle",
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: theme.mutedText, fontSize: 11 },
      },
      series: [
        {
          type: "pie",
          radius: ["52%", "78%"],
          center: ["50%", "44%"],
          cursor: onSliceClick ? "pointer" : "default",
          itemStyle: { borderColor: theme.surface, borderWidth: 2, borderRadius: 4 },
          label: { show: false },
          emphasis: {
            scale: true,
            scaleSize: 4,
            label: {
              show: true,
              color: theme.text,
              fontSize: 13,
              fontWeight: 600,
              formatter: (p: { name: string; percent: number }) => `${p.name}\n${p.percent}%`,
            },
          },
          data: data.map((d, i) => ({
            name: d.name,
            value: d.value,
            itemStyle: { color: paletteColor(theme, i, d.color) },
          })),
        },
      ],
    }),
    [data, formatValue, onSliceClick],
  );

  const summary = useMemo(
    () =>
      data
        .map((d) => `${d.name}: ${formatValue(d.value)} (${total === 0 ? 0 : Math.round((d.value / total) * 100)}%)`)
        .join("; ") + ".",
    [data, total, formatValue],
  );

  const handleClick = useCallback(
    (p: { dataIndex: number }) => {
      const datum = data[p.dataIndex];
      if (datum) onSliceClick?.(datum);
    },
    [data, onSliceClick],
  );

  return (
    <ChartContainer
      buildOption={buildOption}
      ariaLabel={ariaLabel}
      summary={summary}
      height={height}
      className={className}
      empty={empty}
      onDataClick={onSliceClick ? handleClick : undefined}
    />
  );
}
