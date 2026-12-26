import { Suspense } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { RiderTripSimulator } from "./rider-trip-sim";

export const instant = false;

export default function RiderLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <AppShell requiredRole="rider">
        <RiderTripSimulator />
        {children}
      </AppShell>
    </Suspense>
  );
}
