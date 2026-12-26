"use client";

import { api } from "@/lib/api/client";
import { useLiveQuery } from "./use-live-query";

/**
 * The signed-in rider's profile and jobs, kept fresh from every tab: jobs on
 * order changes, the profile on rider changes (availability, location).
 */
export function useRiderData() {
  const me = useLiveQuery("rider-me", () => api.rider.me(), ["rider-updated", "demo-reset"]);
  const tasks = useLiveQuery("rider-tasks", () => api.rider.tasks(), ["order-updated", "demo-reset"]);
  return { me, tasks };
}
