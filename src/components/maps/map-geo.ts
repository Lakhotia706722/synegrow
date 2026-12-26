import { type GeoPoint, type MapMarker, type MapRoute } from "@/lib/types";
import { isUsableLocation } from "@/lib/validations/map";
import { calculateDistance } from "@/features/orders/serviceability";
import { MARKER_RADIUS, markerColorKey, markerStrokeKey, type MapPalette } from "./map-theme";

/**
 * Pure helpers that turn markers and routes into the GeoJSON the map draws.
 * Markers become one circle layer (not one DOM element each), so hundreds of
 * riders stay cheap, and updates replace data instead of rebuilding the map.
 */

type Position = [number, number];

export interface PointFeature {
  type: "Feature";
  id: string;
  geometry: { type: "Point"; coordinates: Position };
  properties: { id: string; color: string; stroke: string; radius: number; selected: boolean; label: string };
}

export interface LineFeature {
  type: "Feature";
  geometry: { type: "LineString"; coordinates: Position[] };
  properties: { id: string; part: "travelled" | "remaining" };
}

export interface FeatureCollection<F> {
  type: "FeatureCollection";
  features: F[];
}

const toPosition = (p: GeoPoint): Position => [p.lng, p.lat];

/** Markers with usable coordinates go on the map; the rest are listed as "location unavailable". */
export function partitionMarkers(markers: readonly MapMarker[]): { placed: MapMarker[]; unplaced: MapMarker[] } {
  const placed: MapMarker[] = [];
  const unplaced: MapMarker[] = [];
  for (const m of markers) (isUsableLocation(m.position) ? placed : unplaced).push(m);
  return { placed, unplaced };
}

/** Routes keep only usable points; a route left with fewer than two is dropped. */
export function usableRoutes(routes: readonly MapRoute[]): MapRoute[] {
  return routes.flatMap((r) => {
    const points = r.points.filter((p) => isUsableLocation(p));
    return points.length >= 2 ? [{ ...r, points }] : [];
  });
}

export function markersToGeoJSON(
  markers: readonly MapMarker[],
  selectedId: string | null,
  palette: MapPalette,
): FeatureCollection<PointFeature> {
  return {
    type: "FeatureCollection",
    features: markers.map((m) => {
      const selected = m.id === selectedId;
      return {
        type: "Feature",
        id: m.id,
        geometry: { type: "Point", coordinates: toPosition(m.position) },
        properties: {
          id: m.id,
          color: palette[markerColorKey(m)],
          stroke: selected ? palette.selectedRing : palette[markerStrokeKey(m)],
          radius: MARKER_RADIUS[m.category] + (selected ? 3 : 0),
          selected,
          label: m.label,
        },
      };
    }),
  };
}

function segmentKm(a: GeoPoint, b: GeoPoint): number {
  return calculateDistance(a.lat, a.lng, b.lat, b.lng);
}

/**
 * Splits a polyline at `progress` (0–1 of its length) into the part already
 * travelled and the part still ahead, both including the split point.
 */
export function splitRoute(points: readonly GeoPoint[], progress: number): { travelled: GeoPoint[]; remaining: GeoPoint[]; at: GeoPoint } {
  const first = points[0];
  if (!first) throw new Error("splitRoute needs at least one point");
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const lengths = points.slice(1).map((pt, i) => segmentKm(points[i]!, pt));
  const total = lengths.reduce((a, b) => a + b, 0);
  if (total === 0 || p === 0) return { travelled: [first], remaining: [...points], at: first };
  if (p === 1) {
    const last = points[points.length - 1]!;
    return { travelled: [...points], remaining: [last], at: last };
  }
  let target = total * p;
  for (let i = 0; i < lengths.length; i++) {
    const len = lengths[i]!;
    const a = points[i]!;
    const b = points[i + 1]!;
    if (target <= len || i === lengths.length - 1) {
      const t = len === 0 ? 1 : Math.min(1, target / len);
      const at = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
      return { travelled: [...points.slice(0, i + 1), at], remaining: [at, ...points.slice(i + 1)], at };
    }
    target -= len;
  }
  const last = points[points.length - 1]!;
  return { travelled: [...points], remaining: [last], at: last };
}

export function routesToGeoJSON(routes: readonly MapRoute[]): FeatureCollection<LineFeature> {
  const features: LineFeature[] = [];
  for (const r of routes) {
    if (r.progress === undefined) {
      features.push({ type: "Feature", geometry: { type: "LineString", coordinates: r.points.map(toPosition) }, properties: { id: r.id, part: "remaining" } });
      continue;
    }
    const { travelled, remaining } = splitRoute(r.points, r.progress);
    if (travelled.length >= 2) {
      features.push({ type: "Feature", geometry: { type: "LineString", coordinates: travelled.map(toPosition) }, properties: { id: r.id, part: "travelled" } });
    }
    if (remaining.length >= 2) {
      features.push({ type: "Feature", geometry: { type: "LineString", coordinates: remaining.map(toPosition) }, properties: { id: r.id, part: "remaining" } });
    }
  }
  return { type: "FeatureCollection", features };
}

/** [[west, south], [east, north]] around the points, or undefined for none. */
export function boundsOf(points: readonly GeoPoint[]): [[number, number], [number, number]] | undefined {
  if (points.length === 0) return undefined;
  let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
  for (const p of points) {
    west = Math.min(west, p.lng);
    east = Math.max(east, p.lng);
    south = Math.min(south, p.lat);
    north = Math.max(north, p.lat);
  }
  return [[west, south], [east, north]];
}

/** Whether this browser can draw WebGL maps. Creates and discards a test context. */
export function hasWebGL(): boolean {
  if (typeof document === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
    if (!gl) return false;
    (gl as WebGLRenderingContext).getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
