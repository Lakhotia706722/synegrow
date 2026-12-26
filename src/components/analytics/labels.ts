import { type OrderStatus, type ServiceType } from "@/lib/types";
import { type ChartColorToken } from "@/components/charts/chart-theme";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  created: "Created",
  confirmed: "Confirmed",
  assigned: "Rider assigned",
  pickedUp: "Picked up",
  inTransit: "In transit",
  outForDelivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
  rto: "Returned (RTO)",
  failed: "Failed",
};

export const SERVICE_SHORT_LABELS: Record<ServiceType, string> = {
  instant: "60-minute",
  sameDay: "Same-day",
  nextDay: "Next-day",
  onDemand: "On-demand",
};

export const SERVICE_COLORS: Record<ServiceType, ChartColorToken> = {
  instant: "chart-1",
  sameDay: "chart-2",
  nextDay: "chart-3",
  onDemand: "chart-5",
};

/** Outcome groups used for status donuts; in-progress statuses are folded together. */
export type OutcomeKey = "delivered" | "inProgress" | "failed" | "rto" | "cancelled";

export const OUTCOME_META: Record<OutcomeKey, { label: string; color: ChartColorToken }> = {
  delivered: { label: "Delivered", color: "success" },
  inProgress: { label: "In progress", color: "chart-1" },
  failed: { label: "Failed", color: "destructive" },
  rto: { label: "Returned (RTO)", color: "chart-3" },
  cancelled: { label: "Cancelled", color: "muted-foreground" },
};

export function outcomeOf(status: OrderStatus): OutcomeKey {
  if (status === "delivered" || status === "failed" || status === "rto" || status === "cancelled") return status;
  return "inProgress";
}
