import { z } from "zod";
import { type GeoPoint } from "@/lib/types";

/** A coordinate pair within the valid latitude/longitude ranges. */
export const geoPointSchema = z.object({
  lat: z.number().finite().min(-90).max(90),
  lng: z.number().finite().min(-180).max(180),
});

/**
 * Whether a point can be put on a map or used for distance. Besides the
 * ranges, (0, 0) is refused: older screens store it when they had no
 * coordinates (e.g. a PIN code outside the network), and it lies in the
 * Atlantic, nowhere near any address we serve.
 */
export function isUsableLocation(point: Partial<GeoPoint> | null | undefined): point is GeoPoint {
  if (!point) return false;
  const parsed = geoPointSchema.safeParse(point);
  return parsed.success && !(parsed.data.lat === 0 && parsed.data.lng === 0);
}

export const mapMarkerSchema = z.object({
  id: z.string().min(1),
  category: z.enum(["rider", "pickup", "dropoff", "hub"]),
  position: geoPointSchema,
  label: z.string().min(1).max(120),
  detail: z.string().max(200).optional(),
  state: z.enum(["default", "available", "busy", "offline", "selected"]).optional(),
});

export const mapRouteSchema = z.object({
  id: z.string().min(1),
  points: z.array(geoPointSchema).min(2, "A route needs at least two points"),
  progress: z.number().min(0).max(1).optional(),
  label: z.string().max(120).optional(),
});
