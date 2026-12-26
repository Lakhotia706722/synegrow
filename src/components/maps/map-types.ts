import { type GeoPoint, type MapMarker, type MapRoute } from "@/lib/types";

export type { MapMarker, MapRoute, MapMarkerCategory, MapMarkerState } from "@/lib/types";

/**
 * - `idle`: not started (off screen, or still checking support)
 * - `loading`: MapLibre or the style is loading
 * - `ready`: map drawn
 * - `tiles-unavailable`: map drawn, but the street tiles failed; markers still show
 * - `unsupported`: no WebGL, so the fallback is shown
 * - `error`: the map failed to start, so the fallback is shown
 */
export type MapStatus = "idle" | "loading" | "ready" | "tiles-unavailable" | "unsupported" | "error";

export interface LiveMapProps {
  /** Accessible name for the map and its list, e.g. "Delivery route". */
  label: string;
  markers: MapMarker[];
  routes?: MapRoute[];
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  /** Used when there is nothing to fit to. */
  center?: GeoPoint;
  zoom?: number;
  /** CSS height of the map area. */
  height?: number | string;
  /**
   * Change this to re-fit the view to the markers (e.g. a new shipment).
   * Marker moves alone never move the camera, so the user's pan and zoom stay put.
   */
  fitKey?: string | number;
  className?: string;
}

/** What the heavy canvas needs; the wrapper has already dropped unusable points. */
export interface MapCanvasProps {
  label: string;
  markers: MapMarker[];
  routes: MapRoute[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  center: GeoPoint;
  zoom: number;
  fitKey?: string | number;
  reducedMotion: boolean;
  onStatus: (status: MapStatus) => void;
}
