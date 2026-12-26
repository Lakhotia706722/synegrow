import { type GeoPoint } from "./address";
import { type TrackingEvent } from "./tracking";

export interface Shipment {
  orderId: string;
  awb: string;
  currentLocation?: GeoPoint;
  estimatedDelivery: string;
  attempts: number;
  events: TrackingEvent[];
}
