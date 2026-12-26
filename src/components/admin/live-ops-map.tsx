"use client";

import { useMemo, useState } from "react";
import { api } from "@/lib/api/client";
import { type AdminLiveSnapshot } from "@/lib/types";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { useLiveQuery } from "@/hooks/use-live-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/maps";
import { cn } from "@/lib/utils";

type Layer = "available" | "busy" | "pickup" | "dropoff" | "hub";

const LAYERS: { id: Layer; label: string }[] = [
  { id: "available", label: "Available riders" },
  { id: "busy", label: "Riders on a job" },
  { id: "pickup", label: "Pickups" },
  { id: "dropoff", label: "Drop-offs" },
  { id: "hub", label: "Hubs" },
];

/**
 * The operations map: riders on shift, open pickups and drop-offs, and hubs,
 * with layer filters. One map instance; markers update in place as riders
 * report positions, so the admin's pan and zoom stay put.
 */
export function LiveOpsMap({ city }: { city: string }) {
  const q = useLiveQuery<AdminLiveSnapshot>(
    `admin-live-${city}`,
    () => api.admin.live(city ? { city } : undefined),
    ["rider-updated", "order-updated", "demo-reset"],
  );
  const [layers, setLayers] = useState<Set<Layer>>(() => new Set<Layer>(["available", "busy", "pickup", "dropoff", "hub"]));
  const [selected, setSelected] = useState<string | null>(null);

  const { markers, routes, counts } = useMemo(() => {
    const snap = q.data;
    const markers: MapMarker[] = [];
    const routes: MapRoute[] = [];
    const counts: Record<Layer, number> = { available: 0, busy: 0, pickup: 0, dropoff: 0, hub: 0 };
    if (!snap) return { markers, routes, counts };
    const riderPos = new Map(snap.riders.map((r) => [r.id, r.location]));
    for (const r of snap.riders) {
      const layer: Layer = r.status === "busy" ? "busy" : "available";
      counts[layer]++;
      if (!layers.has(layer)) continue;
      markers.push({
        id: `rider-${r.id}`,
        category: "rider",
        position: r.location,
        label: r.name,
        detail: `${r.status === "busy" ? `On ${r.activeJobs} job(s)` : "Available"} · ${r.locationUpdatedAt ? "live position" : "home hub position"}`,
        state: r.status === "busy" ? "busy" : "available",
      });
    }
    for (const o of snap.orders) {
      counts[o.leg]++;
      if (!layers.has(o.leg)) continue;
      markers.push({
        id: `order-${o.orderId}`,
        category: o.leg,
        position: o.location,
        label: o.awb,
        detail: `${STATUS_LABELS[o.status]} · ${o.leg === "pickup" ? "pickup point" : "drop-off"}`,
      });
      const from = o.riderId ? riderPos.get(o.riderId) : undefined;
      if (from && o.leg === "dropoff" && layers.has("busy")) {
        routes.push({ id: `route-${o.orderId}`, points: [from, o.location], label: `${o.awb} rider to drop-off` });
      }
    }
    for (const h of snap.hubs) {
      counts.hub++;
      if (!layers.has("hub")) continue;
      markers.push({ id: `hub-${h.id}`, category: "hub", position: h.location, label: h.name, detail: h.city });
    }
    return { markers, routes, counts };
  }, [q.data, layers]);

  function toggle(l: Layer) {
    setLayers((prev) => {
      const next = new Set(prev);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });
  }

  return (
    <Card>
      <CardHeader className="space-y-2">
        <CardTitle className="text-sm font-medium">Live operations{city ? ` · ${city}` : " · all cities"}</CardTitle>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Map layers">
          {LAYERS.map((l) => (
            <button
              key={l.id}
              type="button"
              aria-pressed={layers.has(l.id)}
              onClick={() => toggle(l.id)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/50",
                layers.has(l.id) ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground",
              )}
            >
              {l.label} <span className="tabular-nums">({counts[l.id]})</span>
            </button>
          ))}
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        {q.error && !q.data && <p role="alert" className="text-sm text-danger">{q.error}</p>}
        <LiveMap
          label="Live operations map"
          markers={markers}
          routes={routes}
          selectedId={selected}
          onSelect={setSelected}
          height={380}
          fitKey={city || "all"}
        />
        <p className="text-[11px] text-muted-foreground">
          Positions are simulated. Riders who haven&apos;t reported a live position are shown at their last known point.
        </p>
      </CardContent>
    </Card>
  );
}
