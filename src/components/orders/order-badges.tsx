import { type OrderStatus, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { StatusDot } from "@/components/visuals/status-dot";

/** Status colours shared by every order list and detail view. */
export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  created: "bg-muted text-muted-foreground border-border",
  confirmed: "bg-surface-electric text-electric border-electric/25",
  assigned: "bg-surface-indigo text-primary border-primary/25",
  pickedUp: "bg-surface-violet text-violet border-violet/25",
  inTransit: "bg-surface-warning text-warning-ink border-warning/30",
  outForDelivery: "bg-surface-lime text-lime-ink border-accent/40",
  delivered: "bg-surface-success text-success border-success/25",
  cancelled: "bg-muted text-muted-foreground border-border",
  rto: "bg-surface-danger text-danger border-danger/25",
  failed: "bg-surface-danger text-danger border-danger/25",
};

/** Statuses where a shipment is moving, shown with a gentle pulse. */
const IN_MOTION: ReadonlySet<OrderStatus> = new Set(["assigned", "pickedUp", "inTransit", "outForDelivery"]);

export function OrderStatusBadge({
  status,
  label,
  className,
}: {
  status: OrderStatus;
  /** Text to show; defaults to the status code, as the merchant list always has. */
  label?: string;
  className?: string;
}) {
  return (
    <Badge variant="outline" className={cn("gap-1.5 text-[10px]", ORDER_STATUS_STYLES[status], className)}>
      <StatusDot pulse={IN_MOTION.has(status)} />
      {label ?? status}
    </Badge>
  );
}

export function ServiceBadge({ serviceType, className }: { serviceType: ServiceType; className?: string }) {
  return (
    <Badge variant="outline" className={cn("text-[10px]", className)}>
      {SERVICE_CONFIGS[serviceType].label}
    </Badge>
  );
}
