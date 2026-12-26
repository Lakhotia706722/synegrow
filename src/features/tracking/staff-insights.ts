import { type EtaResult, type Order, type Rider, type SlaEvaluation } from "@/lib/types";
import { estimateArrival } from "./eta";
import { evaluateSla } from "./sla";

/**
 * ETA and SLA as merchants and admins see them. Unlike the public view, staff
 * estimates use the assigned rider's last reported position at every stage.
 * The same function serves the order detail pages and the admin exception
 * queue, so an order is judged the same way everywhere.
 */
export function staffEtaAndSla(order: Order, rider: Rider | undefined, now: Date): { eta: EtaResult; sla: SlaEvaluation } {
  const assigned = rider && order.riderId === rider.id ? rider : undefined;
  const eta = estimateArrival({
    order,
    riderLocation: assigned?.locationUpdatedAt ? assigned.currentLocation : null,
    vehicleType: assigned?.vehicleType,
    now,
  });
  const sla = evaluateSla(order, now, { etaAt: eta.kind === "estimate" ? eta.arrivalAt : undefined });
  return { eta, sla };
}
