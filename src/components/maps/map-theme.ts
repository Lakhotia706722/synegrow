import { type MapMarker, type MapMarkerCategory } from "@/lib/types";

/**
 * Marker colours come from the theme's CSS variables, never hard-coded values,
 * so maps follow the brand and the light/dark theme like everything else.
 */

/** CSS variable for each category (and each rider availability). */
export const MARKER_COLOR_VARS = {
  rider: "--primary",
  pickup: "--chart-3",
  dropoff: "--success",
  hub: "--muted-foreground",
  available: "--success",
  busy: "--warning",
  offline: "--muted-foreground",
  selectedRing: "--foreground",
  route: "--primary",
  routeTravelled: "--muted-foreground",
  surface: "--background",
} as const;

export type MarkerColorKey = keyof typeof MARKER_COLOR_VARS;
export type MapPalette = Record<MarkerColorKey, string>;

export const CATEGORY_LABELS: Record<MapMarkerCategory, string> = {
  rider: "Rider",
  pickup: "Pickup",
  dropoff: "Drop-off",
  hub: "Hub",
};

/** Radius in pixels; riders and the selected marker stand out. */
export const MARKER_RADIUS: Record<MapMarkerCategory, number> = { rider: 8, pickup: 7, dropoff: 7, hub: 5 };

/** Fill colour key: always the category, so a marker's kind is never ambiguous. */
export function markerColorKey(marker: Pick<MapMarker, "category">): MarkerColorKey {
  return marker.category;
}

/**
 * Outline colour key. Riders show availability on the outline (so an
 * "available" rider is never mistaken for a green drop-off); others use the surface.
 */
export function markerStrokeKey(marker: Pick<MapMarker, "category" | "state">): MarkerColorKey {
  if (marker.category === "rider" && (marker.state === "available" || marker.state === "busy" || marker.state === "offline")) {
    return marker.state;
  }
  return "surface";
}

export const RIDER_STATE_LABELS = { available: "Available", busy: "On a delivery", offline: "Offline" } as const;

const FALLBACK_RGB = "rgb(99, 102, 241)";

/**
 * Resolves a CSS variable to an `rgb()` string. Painting one pixel converts
 * any CSS colour syntax (hex today; oklch or color-mix if the theme moves to
 * them) into a form MapLibre's style parser accepts.
 */
export function resolveCssColor(variable: string, root: Element = document.documentElement): string {
  const raw = getComputedStyle(root).getPropertyValue(variable).trim();
  if (!raw) return FALLBACK_RGB;
  const canvas = document.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return FALLBACK_RGB;
  ctx.fillStyle = FALLBACK_RGB;
  ctx.fillStyle = raw;
  ctx.fillRect(0, 0, 1, 1);
  const data = ctx.getImageData(0, 0, 1, 1).data;
  return `rgb(${data[0] ?? 0}, ${data[1] ?? 0}, ${data[2] ?? 0})`;
}

export function resolvePalette(root?: Element): MapPalette {
  const palette = {} as MapPalette;
  for (const key of Object.keys(MARKER_COLOR_VARS) as MarkerColorKey[]) {
    palette[key] = resolveCssColor(MARKER_COLOR_VARS[key], root);
  }
  return palette;
}

/**
 * Raster adjustments for the street tiles. In dark mode, swapping the
 * brightness range inverts the light OSM tiles into a dark base map; the
 * desaturation keeps them behind the markers.
 */
export interface RasterPaint {
  "raster-brightness-min": number;
  "raster-brightness-max": number;
  "raster-saturation": number;
  "raster-contrast": number;
}

export const RASTER_PAINT_KEYS = ["raster-brightness-min", "raster-brightness-max", "raster-saturation", "raster-contrast"] as const;

export function rasterPaint(dark: boolean): RasterPaint {
  return dark
    ? { "raster-brightness-min": 1, "raster-brightness-max": 0, "raster-saturation": -0.7, "raster-contrast": 0.15 }
    : { "raster-brightness-min": 0, "raster-brightness-max": 1, "raster-saturation": -0.35, "raster-contrast": 0 };
}

export function isDarkTheme(root: Element = document.documentElement): boolean {
  return root.classList.contains("dark");
}
