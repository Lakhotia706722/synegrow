import { type OrderStatus, type ServiceType, SERVICE_CONFIGS } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Status colours shared by every order list and detail view. */
export const ORDER_STATUS_STYLES: Record<OrderStatus, string> = {
  created: "bg-muted text-muted-foreground",
  confirmed: "bg-blue-500/10 text-blue-500",
  assigned: "bg-indigo-500/10 text-indigo-500",
  pickedUp: "bg-purple-500/10 text-purple-500",
  inTransit: "bg-amber-500/10 text-amber-500",
  outForDelivery: "bg-orange-500/10 text-orange-500",
  delivered: "bg-success/10 text-success",
  cancelled: "bg-muted text-muted-foreground",
  rto: "bg-danger/10 text-danger",
  failed: "bg-danger/10 text-danger",
};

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
    <Badge variant="outline" className={cn("text-[10px]", ORDER_STATUS_STYLES[status], className)}>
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
