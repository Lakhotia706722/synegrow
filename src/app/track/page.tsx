import { Suspense } from "react";
import TrackSearchView from "./track-search-view";

export default function Page() {
  return (
    <Suspense>
      <TrackSearchView />
    </Suspense>
  );
}
