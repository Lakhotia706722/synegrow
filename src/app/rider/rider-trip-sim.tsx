"use client";

import { useMemo } from "react";
import { riderDaySummary } from "@/features/riders/day-summary";
import { useRiderData } from "@/hooks/use-rider-data";
import { useRiderLocationSim, type SimTrip } from "@/hooks/use-rider-location-sim";

/**
 * Runs the simulated GPS for the signed-in rider on every rider page, once:
 * only while they have an active trip and the tab is visible. Renders nothing.
 */
export function RiderTripSimulator() {
  const { me, tasks } = useRiderData();
  const rider = me.data;
  const active = useMemo(
    () => (tasks.data ? riderDaySummary(tasks.data, new Date()).activeTrip : null),
    [tasks.data],
  );

  const trip: SimTrip | null = useMemo(() => {
    if (!active || !rider || rider.status === "offline") return null;
    if (active.stage === "pickup") {
      return { orderId: active.orderId, leg: "pickup", target: { lat: active.pickup.address.lat, lng: active.pickup.address.lng } };
    }
    const a = active.dropoff.address;
    if (active.stage === "dropoff" && "lat" in a) {
      return { orderId: active.orderId, leg: "dropoff", target: { lat: a.lat, lng: a.lng } };
    }
    return null;
  }, [active, rider]);

  useRiderLocationSim(rider?.id ?? null, rider?.currentLocation ?? null, trip);
  return null;
}
