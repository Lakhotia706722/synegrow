"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, ApiClientError } from "@/lib/api/client";
import { onDataChange } from "@/lib/mock/sync";
import { type PublicTrackingView } from "@/lib/types";

/** Refetches are spaced at least this far apart, however many change notices arrive. */
export const TRACKING_REFRESH_MIN_MS = 3_000;
/** Coming back to a hidden tab refetches if the data is older than this. */
const STALE_ON_RETURN_MS = 30_000;

export type TrackingErrorKind = "not_found" | "expired" | "rate_limited" | "network";

export interface TrackingError {
  kind: TrackingErrorKind;
  message: string;
}

function toTrackingError(e: unknown): TrackingError {
  if (e instanceof ApiClientError) {
    if (e.status === 404) return { kind: "not_found", message: e.message };
    if (e.status === 410) return { kind: "expired", message: e.message };
    if (e.status === 429) return { kind: "rate_limited", message: e.message };
  }
  return { kind: "network", message: "We couldn't load the latest tracking details." };
}

function subscribeOnline(cb: () => void): () => void {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

/** True while the browser reports no network. */
export function useOffline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => !navigator.onLine,
    () => false,
  );
}

export interface TrackingViewState {
  view: PublicTrackingView | null;
  loading: boolean;
  /** Set when the last fetch failed. `view` keeps the last good data. */
  error: TrackingError | null;
  /** When this tab last received data (ms). */
  fetchedAt: number | null;
  refresh: () => void;
}

/**
 * The public view of one shipment, kept current without polling:
 *  - refetches when any tab reports an order or rider change (the notices
 *    carry only IDs, and the public view hides IDs, so every notice is a
 *    candidate), at most once every few seconds;
 *  - defers refetches while the tab is hidden and catches up on return.
 */
export function useTrackingView(token: string): TrackingViewState {
  const [view, setView] = useState<PublicTrackingView | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<TrackingError | null>(null);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);

  const lastStart = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef(false);
  const generation = useRef(0);

  const load = useCallback(() => {
    const gen = ++generation.current;
    lastStart.current = Date.now();
    setLoading(true);
    api.track
      .get(token)
      .then((data) => {
        if (gen !== generation.current) return;
        setView(data);
        setError(null);
        setFetchedAt(Date.now());
      })
      .catch((e: unknown) => {
        if (gen !== generation.current) return;
        const next = toTrackingError(e);
        setError(next);
        // A shipment that no longer exists or expired must not stay on screen.
        if (next.kind === "not_found" || next.kind === "expired") setView(null);
      })
      .finally(() => {
        if (gen === generation.current) setLoading(false);
      });
  }, [token]);

  const schedule = useCallback(() => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      pending.current = true;
      return;
    }
    if (timer.current) return;
    const wait = Math.max(0, lastStart.current + TRACKING_REFRESH_MIN_MS - Date.now());
    timer.current = setTimeout(() => {
      timer.current = null;
      load();
    }, wait);
  }, [load]);

  useEffect(() => {
    const gen = generation;
    const pendingTimer = timer;
    load();
    return () => {
      // Ignore any response still in flight for the previous token.
      gen.current++;
      if (pendingTimer.current) clearTimeout(pendingTimer.current);
      pendingTimer.current = null;
    };
  }, [load]);

  useEffect(() => {
    const offs = [
      onDataChange("order-updated", schedule),
      onDataChange("rider-updated", schedule),
      onDataChange("demo-reset", schedule),
    ];
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (pending.current || Date.now() - lastStart.current > STALE_ON_RETURN_MS) {
        pending.current = false;
        schedule();
      }
    };
    const onOnline = () => schedule();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      offs.forEach((off) => off());
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }, [schedule]);

  return { view, loading, error, fetchedAt, refresh: load };
}

/** A clock that ticks every `intervalMs` (default 30 s). Null until mounted, so prerender never reads the time. */
export function useNow(intervalMs = 30_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
