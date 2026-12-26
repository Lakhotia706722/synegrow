import { Suspense } from "react";
import AdminActivityPage from "./activity-view";

// Rendered only after the browser-side session check in AppShell, so it
// cannot be validated for instant navigation during prerender.
export const instant = false;

export default function Page() {
  return (
    <Suspense>
      <AdminActivityPage />
    </Suspense>
  );
}
