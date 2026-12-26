import { ApiClientError } from "@/lib/api/client";

/** Toast text for a refused order action, shared by the merchant and admin pages. */
export function actionErrorText(e: unknown): { title: string; description: string } {
  if (e instanceof ApiClientError) {
    if (e.code === "STALE_VERSION") return { title: "This order just changed", description: "We've loaded the latest version. Check it and try again." };
    if (e.code === "NO_RIDER_AVAILABLE") return { title: "No rider available", description: "Every nearby rider is busy or offline. Try again in a few minutes." };
    if (e.code === "RIDER_NOT_ELIGIBLE" || e.code === "RIDER_UNAVAILABLE") return { title: "Rider can't take this job", description: e.message };
    if (e.code === "OFFER_PENDING") return { title: "A rider is already considering this job", description: "Wait for the 30-second offer to finish." };
    return { title: "Action failed", description: e.message };
  }
  return { title: "Action failed", description: "Check your connection and try again." };
}

