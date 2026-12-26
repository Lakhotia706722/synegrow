import { MapPinOff } from "lucide-react";
import { type MapMarker, type MapRoute } from "@/lib/types";
import { cn } from "@/lib/utils";
import { CATEGORY_LABELS } from "./map-theme";
import { type MapStatus } from "./map-types";

/**
 * What shows instead of, or alongside, the map when it can't draw everything:
 * a short notice plus a route-progress diagram, so shipment progress is never
 * lost with the map. The full marker list stays available in LiveMap.
 */

const NOTICES: Partial<Record<MapStatus, string>> = {
  unsupported: "This browser can't display the map (WebGL is off or unavailable). Locations are listed below.",
  error: "The map couldn't load. Locations are listed below.",
  "tiles-unavailable": "Street map tiles aren't loading. Positions and routes are still shown.",
};

export function mapNotice(status: MapStatus): string | undefined {
  return NOTICES[status];
}

function endpointLabel(route: MapRoute, markers: readonly MapMarker[], end: "start" | "end"): string {
  const point = end === "start" ? route.points[0] : route.points[route.points.length - 1];
  const match = point && markers.find((m) => m.position.lat === point.lat && m.position.lng === point.lng);
  if (match) return match.label;
  return end === "start" ? CATEGORY_LABELS.pickup : CATEGORY_LABELS.dropoff;
}

export function RouteProgress({ route, markers }: { route: MapRoute; markers: readonly MapMarker[] }) {
  const pct = route.progress === undefined ? undefined : Math.round(Math.min(1, Math.max(0, route.progress)) * 100);
  const from = endpointLabel(route, markers, "start");
  const to = endpointLabel(route, markers, "end");
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">{from}</span>
        {pct !== undefined && <span className="shrink-0 tabular-nums text-muted-foreground">{pct}%</span>}
        <span className="truncate text-right font-medium">{to}</span>
      </div>
      <div
        className="relative h-2 overflow-hidden rounded-full bg-muted"
        role={pct === undefined ? undefined : "progressbar"}
        aria-label={route.label ?? `Route from ${from} to ${to}`}
        aria-valuemin={pct === undefined ? undefined : 0}
        aria-valuemax={pct === undefined ? undefined : 100}
        aria-valuenow={pct}
      >
        {pct !== undefined && (
          <div
            className="absolute inset-y-0 left-0 w-full origin-left rounded-full bg-primary"
            style={{ transform: `scaleX(${pct / 100})` }}
          />
        )}
      </div>
    </div>
  );
}

export interface MapFallbackProps {
  status: MapStatus;
  routes: readonly MapRoute[];
  markers: readonly MapMarker[];
  className?: string;
}

export function MapFallback({ status, routes, markers, className }: MapFallbackProps) {
  const notice = mapNotice(status);
  return (
    <div className={cn("flex h-full flex-col justify-center gap-4 rounded-xl bg-muted/40 p-4", className)}>
      {notice && (
        <p className="flex items-start gap-2 text-sm text-muted-foreground" role="status">
          <MapPinOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {notice}
        </p>
      )}
      {routes.map((r) => (
        <RouteProgress key={r.id} route={r} markers={markers} />
      ))}
    </div>
  );
}
