"use client";

import { useEffect } from "react";
import { Toaster } from "@/components/motion/toast";
import { startMockApi } from "@/lib/mock/setup";
import { onDataChange } from "@/lib/mock/sync";

/** How long another tab waits before reloading, so the resetting tab can finish deleting the database first. */
const RESET_RELOAD_DELAY_MS = 1500;

export function ClientProviders() {
  // Warm up the simulated backend early; API calls also await it on demand.
  useEffect(() => {
    startMockApi().catch((error: unknown) => {
      console.error("Mock API failed to start", error);
    });
  }, []);

  // Demo data was reset in another tab: reload onto the fresh sample data.
  useEffect(
    () =>
      onDataChange("demo-reset", () => {
        setTimeout(() => window.location.reload(), RESET_RELOAD_DELAY_MS);
      }, { otherTabsOnly: true }),
    [],
  );

  return <Toaster />;
}
