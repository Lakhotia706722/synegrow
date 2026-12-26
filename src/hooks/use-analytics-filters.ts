"use client";

import { useCallback, useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type AnalyticsFilters, type DatePreset, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { getPresetRange, type FixedPreset } from "@/features/analytics/filters";

export const DEFAULT_PRESET: FixedPreset = "12m";

const FIXED_PRESETS: ReadonlySet<string> = new Set(["today", "7d", "30d", "90d", "12m"]);

function isFixedPreset(value: string | null): value is FixedPreset {
  return value !== null && FIXED_PRESETS.has(value);
}

/** Analytics filters live in the URL so they survive tab switches, refreshes and shared links. */
export function useAnalyticsFilters(): {
  filters: AnalyticsFilters;
  setFilters: (next: AnalyticsFilters) => void;
  queryString: string;
} {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const paramString = params.toString();

  const filters = useMemo<AnalyticsFilters>(() => {
    const p = new URLSearchParams(paramString);
    const rawPreset = p.get("preset");
    const service = p.get("service");
    const base: AnalyticsFilters = {
      city: p.get("city") ?? undefined,
      serviceType: service && service in SERVICE_CONFIGS ? (service as ServiceType) : undefined,
      compare: p.get("compare") === "1",
    };

    if (rawPreset === "custom") {
      return { ...base, preset: "custom", dateFrom: p.get("from") ?? undefined, dateTo: p.get("to") ?? undefined };
    }

    const preset: FixedPreset = isFixedPreset(rawPreset) ? rawPreset : DEFAULT_PRESET;
    const range = getPresetRange(preset);
    return { ...base, preset, dateFrom: range.from.toISOString(), dateTo: range.to.toISOString() };
  }, [paramString]);

  const setFilters = useCallback(
    (next: AnalyticsFilters) => {
      const p = new URLSearchParams();
      const preset: DatePreset = next.preset ?? DEFAULT_PRESET;
      if (preset !== DEFAULT_PRESET) p.set("preset", preset);
      if (preset === "custom") {
        if (next.dateFrom) p.set("from", next.dateFrom);
        if (next.dateTo) p.set("to", next.dateTo);
      }
      if (next.city) p.set("city", next.city);
      if (next.serviceType) p.set("service", next.serviceType);
      if (next.compare) p.set("compare", "1");
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [router, pathname],
  );

  return { filters, setFilters, queryString: paramString };
}
