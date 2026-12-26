"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MapLibreMap, MapLayerMouseEvent, StyleSpecification } from "maplibre-gl";
import { MAP_TILES, MAP_TILE_ERROR_LIMIT, MAP_WORKER_URL } from "@/config/map";
import { boundsOf, markersToGeoJSON, routesToGeoJSON } from "./map-geo";
import { RASTER_PAINT_KEYS, isDarkTheme, rasterPaint, resolvePalette, type MapPalette } from "./map-theme";
import { type MapCanvasProps } from "./map-types";

/**
 * The WebGL map. Loaded only through LiveMap, which decides whether to render
 * it at all (WebGL available, on screen) and keeps the text alternative.
 *
 * The map is created once per mount; marker, route, selection and theme
 * changes update its data and paint in place.
 */

const SOURCE_MARKERS = "markers";
const SOURCE_ROUTES = "routes";
const LAYER_MARKERS = "marker-circles";

function baseStyle(palette: MapPalette, dark: boolean): StyleSpecification {
  return {
    version: 8,
    sources: {
      tiles: {
        type: "raster",
        tiles: [MAP_TILES.tileUrl],
        tileSize: MAP_TILES.tileSize,
        maxzoom: MAP_TILES.maxZoom,
        attribution: MAP_TILES.attribution,
      },
    },
    layers: [
      // Neutral ground under the tiles, so markers stay readable if tiles fail.
      { id: "ground", type: "background", paint: { "background-color": palette.surface } },
      { id: "tiles", type: "raster", source: "tiles", paint: rasterPaint(dark) },
    ],
  };
}

export default function MapCanvas(props: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const paletteRef = useRef<MapPalette | null>(null);
  const propsRef = useRef(props);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    propsRef.current = props;
  });

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    let tileErrors = 0;
    let started = false;
    let created: MapLibreMap | undefined;
    const container = containerRef.current;
    if (!container) return;
    const { onStatus } = propsRef.current;
    onStatus("loading");

    (async () => {
      try {
        const maplibre = await import("maplibre-gl");
        if (cancelled) return;
        maplibre.setWorkerUrl(`${MAP_WORKER_URL}?v=${maplibre.getVersion()}`);
        const palette = resolvePalette();
        paletteRef.current = palette;
        const { center, zoom, reducedMotion, label } = propsRef.current;

        const map = new maplibre.Map({
          container,
          style: baseStyle(palette, isDarkTheme()),
          center: [center.lng, center.lat],
          zoom,
          minZoom: MAP_TILES.minZoom,
          maxZoom: MAP_TILES.maxZoom,
          // Page scrolling and one-finger swipes pass through; Ctrl/⌘ + scroll or two fingers move the map.
          cooperativeGestures: true,
          attributionControl: { compact: false },
          fadeDuration: reducedMotion ? 0 : 300,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
        });
        created = map;
        mapRef.current = map;
        map.getCanvas().setAttribute("aria-label", `${label} (map)`);
        map.touchZoomRotate.disableRotation();
        map.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");

        map.on("error", (event) => {
          const sourceId = (event as unknown as { sourceId?: string }).sourceId;
          if (sourceId === "tiles") {
            tileErrors += 1;
            if (tileErrors === MAP_TILE_ERROR_LIMIT) propsRef.current.onStatus("tiles-unavailable");
            return;
          }
          if (!started) propsRef.current.onStatus("error");
        });

        map.on("load", () => {
          if (cancelled) return;
          started = true;
          map.addSource(SOURCE_ROUTES, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          map.addSource(SOURCE_MARKERS, { type: "geojson", data: { type: "FeatureCollection", features: [] } });
          map.addLayer({
            id: "route-travelled",
            type: "line",
            source: SOURCE_ROUTES,
            filter: ["==", ["get", "part"], "travelled"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": palette.routeTravelled, "line-width": 4, "line-opacity": 0.5, "line-dasharray": [1, 1.5] },
          });
          map.addLayer({
            id: "route-remaining",
            type: "line",
            source: SOURCE_ROUTES,
            filter: ["==", ["get", "part"], "remaining"],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": palette.route, "line-width": 4, "line-opacity": 0.85 },
          });
          map.addLayer({
            id: LAYER_MARKERS,
            type: "circle",
            source: SOURCE_MARKERS,
            paint: {
              "circle-color": ["get", "color"],
              "circle-radius": ["get", "radius"],
              "circle-stroke-color": ["get", "stroke"],
              "circle-stroke-width": ["case", ["get", "selected"], 3, 2],
            },
          });

          map.on("click", LAYER_MARKERS, (e: MapLayerMouseEvent) => {
            const id = e.features?.[0]?.properties?.id;
            if (typeof id === "string") propsRef.current.onSelect(id);
          });
          map.on("click", (e) => {
            const hit = map.queryRenderedFeatures(e.point, { layers: [LAYER_MARKERS] });
            if (hit.length === 0) propsRef.current.onSelect(null);
          });
          map.on("mouseenter", LAYER_MARKERS, () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", LAYER_MARKERS, () => { map.getCanvas().style.cursor = ""; });

          setLoaded(true);
          if (tileErrors < MAP_TILE_ERROR_LIMIT) propsRef.current.onStatus("ready");
        });
      } catch {
        if (!cancelled) propsRef.current.onStatus("error");
      }
    })();

    return () => {
      cancelled = true;
      created?.remove();
      if (mapRef.current === created) mapRef.current = null;
    };
  }, []);

  // Data: markers, routes and selection replace the sources' data in place.
  const { markers, routes, selectedId } = props;
  useEffect(() => {
    const map = mapRef.current;
    const palette = paletteRef.current;
    if (!loaded || !map || !palette) return;
    (map.getSource(SOURCE_MARKERS) as GeoJSONSource | undefined)?.setData(markersToGeoJSON(markers, selectedId, palette));
    (map.getSource(SOURCE_ROUTES) as GeoJSONSource | undefined)?.setData(routesToGeoJSON(routes));
  }, [loaded, markers, routes, selectedId]);

  // Camera: fit once loaded and whenever fitKey changes, never on plain marker moves.
  const { fitKey } = props;
  useEffect(() => {
    const map = mapRef.current;
    if (!loaded || !map) return;
    const { markers: m, routes: r, reducedMotion, center, zoom } = propsRef.current;
    const points = [...m.map((x) => x.position), ...r.flatMap((x) => x.points)];
    const bounds = boundsOf(points);
    const duration = reducedMotion ? 0 : 600;
    if (!bounds) {
      map.jumpTo({ center: [center.lng, center.lat], zoom });
    } else if (points.length === 1 || (bounds[0][0] === bounds[1][0] && bounds[0][1] === bounds[1][1])) {
      map.easeTo({ center: bounds[0], zoom: 14, duration });
    } else {
      map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration });
    }
  }, [loaded, fitKey]);

  // Theme: follow light/dark switches without recreating the map.
  useEffect(() => {
    if (!loaded) return;
    const root = document.documentElement;
    const observer = new MutationObserver(() => {
      const map = mapRef.current;
      if (!map) return;
      const palette = resolvePalette();
      paletteRef.current = palette;
      const raster = rasterPaint(isDarkTheme());
      for (const key of RASTER_PAINT_KEYS) map.setPaintProperty("tiles", key, raster[key]);
      map.setPaintProperty("ground", "background-color", palette.surface);
      map.setPaintProperty("route-remaining", "line-color", palette.route);
      map.setPaintProperty("route-travelled", "line-color", palette.routeTravelled);
      const { markers: m, selectedId: sel } = propsRef.current;
      (map.getSource(SOURCE_MARKERS) as GeoJSONSource | undefined)?.setData(markersToGeoJSON(m, sel, palette));
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, [loaded]);

  // MapLibre's stylesheet sets `.maplibregl-map { position: relative }` on the
  // container, which would override `absolute inset-0` and collapse it to zero
  // height. The outer element does the positioning; MapLibre gets a full-size box.
  return (
    <div className="absolute inset-0">
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}
