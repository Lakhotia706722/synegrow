"use client";

import { useEffect, useRef } from "react";
import { type GeoPoint } from "@/lib/types";
import { api, ApiClientError } from "@/lib/api/client";
import { simulateRiderMovement } from "@/features/riders/simulator";

/** One simulated GPS fix every 5 seconds while a trip is active. */
export const LOCATION_TICK_MS = 5_000;
/** Steps to cover one leg, so a leg takes about a minute in the demo. */
export const LEG_STEPS = 12;

export interface SimTrip {
  orderId: string;
  /** "pickup": heading to the merchant; "dropoff": heading to the customer. */
  leg: "pickup" | "dropoff";
  target: GeoPoint;
}

/**
 * Simulated rider movement (no real GPS in Release 1). Runs only while the
 * rider has an active trip and this tab is visible: it walks the rider toward
 * the leg's target with `simulateRiderMovement` and reports each step through
 * the normal location API, which every permitted view then reads. It stops as
 * soon as there's no trip, the tab is hidden, or the API says the trip ended.
 */
export function useRiderLocationSim(riderId: string | null, start: GeoPoint | null, trip: SimTrip | null): void {
  const position = useRef<GeoPoint | null>(start);
  // Latest known start, read only when a new leg begins.
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
    if (!position.current) position.current = start;
  }, [start]);

  const legKey = trip ? `${trip.orderId}:${trip.leg}:${trip.target.lat},${trip.target.lng}` : null;
  const targetLat = trip?.target.lat;
  const targetLng = trip?.target.lng;

  useEffect(() => {
    if (!riderId || !legKey || targetLat === undefined || targetLng === undefined) return;
    const from = position.current ?? startRef.current;
    if (!from) return;
    const path = simulateRiderMovement(from, { lat: targetLat, lng: targetLng }, LEG_STEPS * LOCATION_TICK_MS, LEG_STEPS);
    let index = 1;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;

    const step = async () => {
      if (stopped || document.visibilityState === "hidden") return;
      const next = path[Math.min(index, path.length - 1)];
      if (!next) return;
      index++;
      const point = { lat: next.lat, lng: next.lng };
      position.current = point;
      try {
        await api.riders.updateLocation(riderId, point);
      } catch (e) {
        // The trip ended elsewhere (delivered, reassigned): stop reporting.
        if (e instanceof ApiClientError && (e.code === "NO_ACTIVE_TRIP" || e.status === 404)) stop();
      }
      // Arrived: keep the last fix, stop sending duplicates.
      if (index >= path.length) stop();
    };
    const run = () => {
      if (timer || stopped) return;
      timer = setInterval(() => void step(), LOCATION_TICK_MS);
    };
    const pause = () => {
      if (timer) clearInterval(timer);
      timer = null;
    };
    function stop() {
      stopped = true;
      pause();
    }
    const onVisibility = () => (document.visibilityState === "hidden" ? pause() : run());

    if (document.visibilityState !== "hidden") {
      void step();
      run();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      pause();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [riderId, legKey, targetLat, targetLng]);
}
