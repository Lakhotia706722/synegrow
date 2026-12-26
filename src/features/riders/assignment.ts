import { type Rider, type Order, type GeoPoint } from "@/lib/types";
import { calculateDistance } from "@/features/orders/serviceability";
import { transition } from "@/features/orders/state-machine";

export function findNearestAvailableRider(
  riders: Rider[],
  hubId: string,
  location: GeoPoint,
): Rider | null {
  const available = riders.filter(
    (r) => r.hubId === hubId && r.status === "available",
  );
  if (available.length === 0) return null;

  let nearest = available[0]!;
  let minDist = calculateDistance(
    location.lat, location.lng,
    nearest.currentLocation.lat, nearest.currentLocation.lng,
  );

  for (let i = 1; i < available.length; i++) {
    const r = available[i]!;
    const dist = calculateDistance(
      location.lat, location.lng,
      r.currentLocation.lat, r.currentLocation.lng,
    );
    if (dist < minDist) {
      minDist = dist;
      nearest = r;
    }
  }

  return nearest;
}

export function assignRider(
  order: Order,
  rider: Rider,
): { order: Order; rider: Rider } {
  if (rider.status !== "available") {
    throw new Error(`Rider ${rider.id} is not available (status: ${rider.status})`);
  }

  const { order: updatedOrder } = transition(order, "assigned", rider.id, `Assigned to rider ${rider.name}`);
  const updatedRider: Rider = {
    ...rider,
    status: "busy",
  };

  return {
    order: { ...updatedOrder, riderId: rider.id },
    rider: updatedRider,
  };
}

export function releaseRider(rider: Rider): Rider {
  return {
    ...rider,
    status: "available",
    deliveriesToday: rider.deliveriesToday + 1,
  };
}
