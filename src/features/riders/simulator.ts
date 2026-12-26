import { type GeoPoint, type Order } from "@/lib/types";

export interface LocationUpdate {
  lat: number;
  lng: number;
  timestamp: number;
  progressPercent: number;
}

export interface SimulationStep {
  label: string;
  timestamp: number;
  location: GeoPoint;
  status: string;
}

function interpolate(from: GeoPoint, to: GeoPoint, t: number): GeoPoint {
  return {
    lat: from.lat + (to.lat - from.lat) * t,
    lng: from.lng + (to.lng - from.lng) * t,
  };
}

export function simulateRiderMovement(
  from: GeoPoint,
  to: GeoPoint,
  durationMs: number,
  steps = 10,
): LocationUpdate[] {
  const updates: LocationUpdate[] = [];
  const startTime = Date.now();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = interpolate(from, to, t);
    updates.push({
      lat: point.lat,
      lng: point.lng,
      timestamp: startTime + Math.round(t * durationMs),
      progressPercent: Math.round(t * 100),
    });
  }

  return updates;
}

export function simulateDeliveryJourney(order: Order): SimulationStep[] {
  const now = Date.now();
  const pickup = { lat: order.pickupAddress.lat, lng: order.pickupAddress.lng };
  const delivery = { lat: order.deliveryAddress.lat, lng: order.deliveryAddress.lng };

  // Mid-point between pickup and delivery for transit
  const mid = interpolate(pickup, delivery, 0.5);

  const steps: SimulationStep[] = [
    { label: "Rider assigned", timestamp: now, location: pickup, status: "assigned" },
    { label: "Moving to pickup", timestamp: now + 5 * 60 * 1000, location: interpolate(pickup, pickup, 0.5), status: "assigned" },
    { label: "At pickup location", timestamp: now + 10 * 60 * 1000, location: pickup, status: "assigned" },
    { label: "Package picked up", timestamp: now + 12 * 60 * 1000, location: pickup, status: "pickedUp" },
    { label: "In transit", timestamp: now + 20 * 60 * 1000, location: mid, status: "inTransit" },
    { label: "Out for delivery", timestamp: now + 35 * 60 * 1000, location: interpolate(mid, delivery, 0.5), status: "outForDelivery" },
    { label: "At delivery location", timestamp: now + 50 * 60 * 1000, location: delivery, status: "outForDelivery" },
    { label: "Package delivered", timestamp: now + 55 * 60 * 1000, location: delivery, status: "delivered" },
  ];

  return steps;
}
