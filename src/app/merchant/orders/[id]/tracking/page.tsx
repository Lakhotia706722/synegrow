import { Suspense } from "react";
import TrackingPage from "./tracking-detail";

// Rendered only after the browser-side session check in AppShell, so it
// cannot be validated for instant navigation during prerender.
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <TrackingPage />
    </Suspense>
  );
}
