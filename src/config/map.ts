/**
 * Map tile provider. This is Release 1's only external service: the street map
 * behind the markers comes from a third-party raster tile server, requested by
 * the visitor's browser. Markers, routes and every list/diagram alternative
 * work without it.
 *
 * Default: the OpenStreetMap Foundation's public tile server. Its tile usage
 * policy (https://operations.osmfoundation.org/policies/tiles/) allows light
 * use with visible attribution, and forbids bulk downloading, prefetching and
 * heavy traffic. That suits a demo; a production deployment with real traffic
 * must point NEXT_PUBLIC_MAP_TILE_URL at its own or a commercial provider.
 *
 * NEXT_PUBLIC_ values are inlined at build time, so changing them needs a rebuild.
 * Never put a secret here: anything in this file reaches the browser.
 */

export interface MapTileConfig {
  /** XYZ template with {z}/{x}/{y}. */
  tileUrl: string;
  attribution: string;
  tileSize: number;
  maxZoom: number;
  /** Map is not drawn below this zoom, which keeps tile requests down. */
  minZoom: number;
}

const DEFAULT_TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const DEFAULT_ATTRIBUTION =
  '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';

export const MAP_TILES: MapTileConfig = {
  tileUrl: process.env.NEXT_PUBLIC_MAP_TILE_URL || DEFAULT_TILE_URL,
  attribution: process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || DEFAULT_ATTRIBUTION,
  tileSize: 256,
  maxZoom: 19,
  minZoom: 3,
};

/** Plain-text attribution for the list and fallback views, which don't render HTML. */
export const MAP_ATTRIBUTION_TEXT = MAP_TILES.attribution.replace(/<[^>]*>/g, "");

/**
 * Served from /public (like MSW's worker): MapLibre runs its tile parsing in a
 * Web Worker, and a bundled chunk can't locate the file next to it. Kept in
 * step with node_modules by `npm run sync:map-worker`; a test fails if it drifts.
 */
export const MAP_WORKER_URL = "/vendor/maplibre-gl-worker.mjs";

/** Requests to the tile server before the map gives up and shows a notice. */
export const MAP_TILE_ERROR_LIMIT = 3;
