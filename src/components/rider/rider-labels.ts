import { type OrderStatus, type RiderTaskView } from "@/lib/types";
import { ApiClientError } from "@/lib/api/client";

/** What the rider should do next, by job status. */
export const RIDER_NEXT_STEP: Partial<Record<OrderStatus, string>> = {
  confirmed: "New offer: accept to take this job",
  assigned: "Go to pickup and collect with the pickup code",
  pickedUp: "Package collected: start the trip",
  inTransit: "On the way: mark out for delivery near the customer",
  outForDelivery: "Hand over with the customer's delivery code",
  delivered: "Delivered",
  failed: "Attempt failed",
  rto: "Returned to origin",
  cancelled: "Cancelled",
};

export function formatClock(iso: string | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });
}

/** One line of address for a task card. */
export function addressLine(address: RiderTaskView["dropoff"]["address"]): string {
  const parts = "line1" in address ? [address.line1, address.city, address.pinCode] : [address.city, address.pinCode];
  return parts.filter(Boolean).join(", ");
}

/** Plain-language text for a refused rider action. */
export function riderActionErrorText(e: unknown): string {
  if (e instanceof ApiClientError) {
    switch (e.code) {
      case "OFFER_EXPIRED":
        return "This offer has expired.";
      case "STALE_VERSION":
        return "This job changed a moment ago. We've reloaded it.";
      case "NOT_FOUND":
        return "This job is no longer yours.";
      case "RIDER_UNAVAILABLE":
        return "Go online before accepting jobs.";
      case "INVALID_OTP":
        return "That code doesn't match. Check it with the person handing over the package.";
      case "INVALID_TRANSITION":
        return "This step was already done, or isn't possible now. We've reloaded the job.";
      default:
        return e.message;
    }
  }
  return "Something went wrong. Check your connection and try again.";
}
