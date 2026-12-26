import { type GeoPoint } from "./address";

/** What a marker stands for. Drives its colour, size and legend label. */
export type MapMarkerCategory = "rider" | "pickup" | "dropoff" | "hub";

/** Rider markers carry their availability; other categories use "default". */
export type MapMarkerState = "default" | "available" | "busy" | "offline" | "selected";

export interface MapMarker {
  /** Stable across updates, so the map can update a marker in place. */
  id: string;
  category: MapMarkerCategory;
  position: GeoPoint;
  /** Short name shown in the details panel and the text list. */
  label: string;
  /** Extra line for the details panel, such as an address or a status. */
  detail?: string;
  state?: MapMarkerState;
}

/**
 * A line on the map, e.g. pickup → drop-off. `points` are in travel order.
 * `progress` (0–1) is how far along it the shipment is, used by the text
 * alternative and to style the travelled part.
 */
export interface MapRoute {
  id: string;
  points: GeoPoint[];
  progress?: number;
  label?: string;
}
