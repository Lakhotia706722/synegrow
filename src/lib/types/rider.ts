import { type GeoPoint } from "./address";

export type VehicleType = "bike" | "scooter" | "van";
export type RiderStatus = "available" | "busy" | "offline";

export interface Rider {
  id: string;
  name: string;
  phone: string;
  vehicleType: VehicleType;
  hubId: string;
  status: RiderStatus;
  currentLocation: GeoPoint;
  /** When `currentLocation` was last reported. Missing for seeded positions, which are not live fixes. */
  locationUpdatedAt?: string;
  rating: number;
  deliveriesToday: number;
  earningsToday: number;
}
