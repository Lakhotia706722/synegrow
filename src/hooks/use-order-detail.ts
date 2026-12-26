"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiClientError } from "@/lib/api/client";
import { type Order, type OrderInsights } from "@/lib/types";
import { onDataChange } from "@/lib/mock/sync";

/**
 * One order and its insights for the merchant and admin detail pages. Refetches
 * when this order changes in any tab, when its rider reports a new position
 * (at most every 3 s), and when a pending offer runs out.
 */
export function useOrderDetail(orderId: string) {
  const [order, setOrder] = useState<Order | null>(null);
  const [insights, setInsights] = useState<OrderInsights | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const riderRef = useRef<string | undefined>(undefined);
  const lastRiderRefresh = useRef(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.orders.get(orderId), api.orders.insights(orderId)])
      .then(([o, i]) => {
        if (cancelled) return;
        setOrder(o);
        setInsights(i);
        setNotFound(false);
        setError(null);
        riderRef.current = o.riderId;
        setNow(Date.now());
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        if (e instanceof ApiClientError && e.status === 404) setNotFound(true);
        else setError(e instanceof Error ? e.message : "Could not load this order.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [orderId, version]);

  useEffect(() => {
    const offOrder = onDataChange("order-updated", (ref) => {
      if (ref.id === orderId) refresh();
    });
    const offRider = onDataChange("rider-updated", (ref) => {
      if (ref.id !== riderRef.current) return;
      const t = Date.now();
      if (t - lastRiderRefresh.current < 3000) return;
      lastRiderRefresh.current = t;
      refresh();
    });
    const offReset = onDataChange("demo-reset", refresh);
    return () => {
      offOrder();
      offRider();
      offReset();
    };
  }, [orderId, refresh]);

  // Count down a pending offer, then refetch to show what happened.
  const offerEnd = insights?.offer?.state === "pending" ? new Date(insights.offer.expiresAt).getTime() : null;
  useEffect(() => {
    if (!offerEnd) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= offerEnd + 1500) {
        clearInterval(timer);
        refresh();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [offerEnd, refresh]);

  return { order, insights, loading, notFound, error, refresh, now };
}
