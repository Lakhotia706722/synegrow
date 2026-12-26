"use client";

import { useEffect, useRef, useState } from "react";
import type { EChartsCoreOption, EChartsType } from "echarts/core";
import { useReducedMotion } from "@/lib/animations/use-reduced-motion";
import { Skeleton } from "@/components/motion/skeleton";
import { cn } from "@/lib/utils";
import { readChartTheme, type ChartTheme } from "./chart-theme";

export interface ChartClickParams {
  name: string;
  seriesName?: string;
  dataIndex: number;
}

export type OptionBuilder = (theme: ChartTheme) => Record<string, unknown>;

type EChartsCore = typeof import("echarts/core");

let loader: Promise<EChartsCore> | null = null;

/** Loads only the ECharts modules we use, once, in a separate chunk. */
function loadECharts(): Promise<EChartsCore> {
  loader ??= Promise.all([
    import("echarts/core"),
    import("echarts/renderers"),
    import("echarts/charts"),
    import("echarts/components"),
  ]).then(([core, renderers, charts, components]) => {
    core.use([
      renderers.CanvasRenderer,
      charts.LineChart,
      charts.BarChart,
      charts.PieChart,
      components.GridComponent,
      components.TooltipComponent,
      components.LegendComponent,
    ]);
    return core;
  });
  return loader;
}

interface ChartContainerProps {
  /** Must be memoised by the caller; a new identity re-applies the option. */
  buildOption: OptionBuilder;
  ariaLabel: string;
  /** Text alternative read by screen readers. */
  summary?: string;
  height?: string;
  className?: string;
  empty?: boolean;
  emptyMessage?: string;
  onDataClick?: (params: ChartClickParams) => void;
}

export function ChartContainer({
  buildOption,
  ariaLabel,
  summary,
  height = "h-72",
  className,
  empty = false,
  emptyMessage = "No data for the selected filters",
  onDataClick,
}: ChartContainerProps) {
  const elRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<EChartsType | null>(null);
  const clickRef = useRef(onDataClick);
  const reducedMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [themeVersion, setThemeVersion] = useState(0);

  useEffect(() => {
    clickRef.current = onDataClick;
  }, [onDataClick]);

  useEffect(() => {
    if (empty) return;
    const el = elRef.current;
    if (!el) return;

    let disposed = false;
    let observer: ResizeObserver | null = null;

    loadECharts()
      .then((echarts) => {
        if (disposed) return;
        const chart = echarts.init(el, undefined, { renderer: "canvas" });
        chartRef.current = chart;
        chart.on("click", (params) => {
          const p = params as unknown as ChartClickParams;
          clickRef.current?.({ name: p.name, seriesName: p.seriesName, dataIndex: p.dataIndex });
        });
        observer = new ResizeObserver(() => chart.resize());
        observer.observe(el);
        setReady(true);
      })
      .catch(() => {
        if (!disposed) setFailed(true);
      });

    return () => {
      disposed = true;
      observer?.disconnect();
      chartRef.current?.dispose();
      chartRef.current = null;
      setReady(false);
    };
  }, [empty]);

  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!ready || !chart) return;
    const theme = readChartTheme();
    const option: EChartsCoreOption = {
      animation: !reducedMotion,
      animationDuration: reducedMotion ? 0 : 500,
      animationDurationUpdate: reducedMotion ? 0 : 300,
      textStyle: { color: theme.text, fontFamily: theme.fontFamily },
      ...buildOption(theme),
    };
    chart.setOption(option, { notMerge: true });
  }, [ready, buildOption, reducedMotion, themeVersion]);

  if (empty) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-[10px] border border-dashed border-border px-4 text-center text-sm text-muted-foreground",
          height,
          className,
        )}
        role="note"
        aria-label={`${ariaLabel}: ${emptyMessage}`}
      >
        {emptyMessage}
      </div>
    );
  }

  return (
    <figure className={cn("relative m-0", height, className)} aria-label={ariaLabel}>
      {!ready && !failed && <Skeleton className="absolute inset-0 rounded-[10px]" />}
      {failed && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground" role="alert">
          Chart could not be loaded.
        </div>
      )}
      <div ref={elRef} className="h-full w-full" aria-hidden="true" />
      {summary && <figcaption className="sr-only">{summary}</figcaption>}
    </figure>
  );
}
