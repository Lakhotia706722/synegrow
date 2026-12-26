"use client";

import { useMemo } from "react";
import { useAuthStore } from "@/stores/auth";
import { type AnalyticsQueryParams } from "@/lib/api/client";
import { type AnalyticsFilters } from "@/lib/types";
import { useAnalyticsFilters } from "@/hooks/use-analytics-filters";

interface AnalyticsContext {
  merchantId: string | undefined;
  filters: AnalyticsFilters;
  /** Null until a merchant is known; pass straight to the API client. */
  params: AnalyticsQueryParams | null;
  /** Stable cache key for useLiveQuery covering merchant + every filter. */
  key: string | null;
}

export function useAnalyticsContext(): AnalyticsContext {
  const merchantId = useAuthStore((s) => s.user?.merchantId);
  const { filters } = useAnalyticsFilters();

  return useMemo(() => {
    if (!merchantId) return { merchantId, filters, params: null, key: null };
    const params: AnalyticsQueryParams = {
      merchantId,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
      city: filters.city,
      serviceType: filters.serviceType,
      compare: filters.compare || undefined,
    };
    return { merchantId, filters, params, key: JSON.stringify(params) };
  }, [merchantId, filters]);
}
