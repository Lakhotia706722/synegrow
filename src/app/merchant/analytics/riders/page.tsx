import { RidersView } from "./riders-view";

// Rendered only after the browser-side session check in AppShell, so it
// cannot be validated for instant navigation during prerender.
export const instant = false;

export default function AnalyticsRidersPage() {
  return <RidersView />;
}
