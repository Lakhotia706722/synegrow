"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { List, X } from "lucide-react";
import { type GeoPoint, type MapMarker } from "@/lib/types";
import { useReducedMotion } from "@/lib/animations";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { cn } from "@/lib/utils";
import { MapFallback, RouteProgress, mapNotice } from "./map-fallback";
import { hasWebGL, partitionMarkers, usableRoutes } from "./map-geo";
import { CATEGORY_LABELS, RIDER_STATE_LABELS } from "./map-theme";
import { type LiveMapProps, type MapStatus } from "./map-types";

/**
 * Reusable map for tracking, rider and admin views.
 *
 * This wrapper is light: MapLibre (≈1 MB) and its CSS load only when the map is
 * about to scroll into view in a browser with WebGL. Without WebGL, or if the
 * map fails, a route diagram replaces it. The list of locations is always
 * available, as the text alternative to the map.
 */

const MapCanvas = dynamic(() => import("./map-canvas"), {
  loading: () => <Skeleton className="absolute inset-0 rounded-none" />,
});

/** Mumbai, where the seeded network starts; used only when there is nothing to show. */
const DEFAULT_CENTER: GeoPoint = { lat: 19.076, lng: 72.8777 };

function markerSummary(m: MapMarker): string {
  const parts = [CATEGORY_LABELS[m.category]];
  if (m.category === "rider" && (m.state === "available" || m.state === "busy" || m.state === "offline")) {
    parts.push(RIDER_STATE_LABELS[m.state]);
  }
  return parts.join(" · ");
}

export function LiveMap({
  label,
  markers,
  routes = [],
  selectedId: selectedProp,
  onSelect,
  center,
  zoom = 12,
  height = 320,
  fitKey,
  className,
}: LiveMapProps) {
  const reducedMotion = useReducedMotion();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [visible, setVisible] = useState(false);
  const [status, setStatus] = useState<MapStatus>("idle");
  const [showList, setShowList] = useState(false);
  const [ownSelection, setOwnSelection] = useState<string | null>(null);

  const selectedId = selectedProp !== undefined ? selectedProp : ownSelection;
  const select = (id: string | null) => {
    if (onSelect) onSelect(id);
    else setOwnSelection(id);
  };

  const { placed, unplaced } = useMemo(() => partitionMarkers(markers), [markers]);
  const drawableRoutes = useMemo(() => usableRoutes(routes), [routes]);
  const selected = markers.find((m) => m.id === selectedId) ?? null;

  useEffect(() => {
    setWebgl(hasWebGL());
  }, []);

  // Start loading just before the map scrolls into view, then keep it.
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || visible) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setVisible(true);
      },
      { rootMargin: "200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  const failed = webgl === false || status === "error";
  const shownStatus: MapStatus = webgl === false ? "unsupported" : status;
  const notice = status === "tiles-unavailable" ? mapNotice(status) : undefined;
  const categories = [...new Set(placed.map((m) => m.category))];

  return (
    <section className={cn("space-y-2", className)} aria-label={label}>
      <div
        ref={wrapperRef}
        className="relative overflow-hidden rounded-xl border bg-muted/30"
        style={{ height }}
      >
        {failed ? (
          <MapFallback status={shownStatus} routes={drawableRoutes} markers={placed} />
        ) : webgl && visible ? (
          <MapCanvas
            label={label}
            markers={placed}
            routes={drawableRoutes}
            selectedId={selectedId}
            onSelect={select}
            center={center ?? placed[0]?.position ?? DEFAULT_CENTER}
            zoom={zoom}
            fitKey={fitKey}
            reducedMotion={reducedMotion}
            onStatus={setStatus}
          />
        ) : (
          <Skeleton className="absolute inset-0 rounded-none" />
        )}

        {notice && (
          <p
            role="status"
            className="absolute left-2 right-2 top-2 rounded-lg bg-background/90 px-3 py-2 text-xs text-muted-foreground shadow-sm sm:right-auto sm:max-w-xs"
          >
            {notice}
          </p>
        )}

        {selected && !failed && (
          <div className="absolute bottom-2 left-2 right-2 flex items-start justify-between gap-2 rounded-lg border bg-background/95 p-3 shadow-sm sm:right-auto sm:w-72">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{selected.label}</p>
              <p className="text-xs text-muted-foreground">{markerSummary(selected)}</p>
              {selected.detail && <p className="mt-0.5 break-words text-xs text-muted-foreground">{selected.detail}</p>}
            </div>
            <Button variant="ghost" size="icon-sm" aria-label="Close details" onClick={() => select(null)}>
              <X className="size-4" />
            </Button>
          </div>
        )}
      </div>

      {notice && drawableRoutes.length > 0 && (
        <div className="space-y-2">
          {drawableRoutes.map((r) => (
            <RouteProgress key={r.id} route={r} markers={placed} />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground" aria-label="Map legend">
          {categories.map((c) => (
            <li key={c} className="flex items-center gap-1.5">
              <span aria-hidden="true" className={cn("size-2.5 rounded-full", LEGEND_DOT[c])} />
              {CATEGORY_LABELS[c]}
            </li>
          ))}
        </ul>
        {/* Without a map the list is always shown, so there is nothing to toggle. */}
        {!failed && (
          <Button
            variant="ghost"
            size="sm"
            aria-expanded={showList}
            aria-controls={listId}
            onClick={() => setShowList((v) => !v)}
          >
            <List className="mr-1.5 size-3.5" aria-hidden="true" />
            {showList ? "Hide list" : "Show as list"}
          </Button>
        )}
      </div>

      {/* The text alternative. Collapsed, it stays readable to screen readers. */}
      <div id={listId} className={showList || failed ? undefined : "sr-only"}>
        <ul className="divide-y rounded-xl border text-sm">
          {[...placed, ...unplaced].map((m) => {
            const isPlaced = !unplaced.includes(m);
            const content = (
              <span className="min-w-0">
                <span className="block truncate font-medium">{m.label}</span>
                <span className="block text-xs text-muted-foreground">
                  {markerSummary(m)}
                  {m.detail ? ` · ${m.detail}` : ""}
                  {isPlaced ? "" : " · Location unavailable"}
                </span>
              </span>
            );
            return (
              <li key={m.id}>
                {/* Rows select a marker on the map, so they are buttons only while the map is shown. */}
                {showList && isPlaced && !failed ? (
                  <button
                    type="button"
                    onClick={() => select(m.id)}
                    aria-pressed={m.id === selectedId}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      m.id === selectedId && "bg-muted",
                    )}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex items-center justify-between gap-2 px-3 py-2">{content}</div>
                )}
              </li>
            );
          })}
          {markers.length === 0 && <li className="px-3 py-2 text-muted-foreground">No locations to show yet.</li>}
        </ul>
      </div>
    </section>
  );
}

const LEGEND_DOT: Record<MapMarker["category"], string> = {
  rider: "bg-primary",
  pickup: "bg-chart-3",
  dropoff: "bg-success",
  hub: "bg-muted-foreground",
};
