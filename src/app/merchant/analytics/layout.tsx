import { Suspense } from "react";
import { AnalyticsShell } from "./analytics-shell";

export default function AnalyticsLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <AnalyticsShell>{children}</AnalyticsShell>
    </Suspense>
  );
}
