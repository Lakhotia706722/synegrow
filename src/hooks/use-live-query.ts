"use client";

import { useEffect, useState } from "react";
import { onDataChange, type SyncMessageType } from "@/lib/mock/sync";

const DEFAULT_TOPICS: readonly SyncMessageType[] = ["order-updated"];

interface LiveQueryState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  retry: () => void;
}

/**
 * Fetches on mount and whenever `key` changes, and refetches when any tab
 * (this one included) reports a change on one of `topics`. Previous data stays
 * visible during refetches. `key` must capture every input the fetcher depends on.
 */
export function useLiveQuery<T>(
  key: string | null,
  fetcher: () => Promise<T>,
  topics: readonly SyncMessageType[] = DEFAULT_TOPICS,
): LiveQueryState<T> {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const topicKey = topics.join(",");
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    const offs = topicKey.split(",").map((t) => onDataChange(t as SyncMessageType, bump));
    return () => offs.forEach((off) => off());
  }, [topicKey]);

  useEffect(() => {
    if (key === null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetcher()
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Failed to load analytics");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // fetcher is intentionally excluded: callers pass inline closures, and `key` encodes their inputs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version]);

  return { data, loading, error, retry: () => setVersion((v) => v + 1) };
}
