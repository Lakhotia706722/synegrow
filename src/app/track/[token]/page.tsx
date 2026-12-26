import { Suspense } from "react";
import TrackingView from "./tracking-view";

// The shipment is fetched in the browser from the simulated API, so nothing
// here can be validated for instant navigation during prerender.
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <TrackingView />
    </Suspense>
  );
}
