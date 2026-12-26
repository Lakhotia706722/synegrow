import Link from "next/link";
import { ChevronRight, IndianRupee, MapPin, Store } from "lucide-react";
import { type RiderTaskView } from "@/lib/types";
import { formatPaise } from "@/lib/format";
import { Card, CardContent } from "@/components/ui/card";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { RIDER_NEXT_STEP, addressLine, formatClock } from "./rider-labels";

/** One job in the rider's list. The whole card opens the job. */
export function RiderTaskCard({ task }: { task: RiderTaskView }) {
  const promise = formatClock(task.promisedBy);
  return (
    <Card className="transition-colors hover:bg-muted/40">
      <CardContent className="p-0">
        <Link
          href={`/rider/tasks/${task.orderId}`}
          className="flex items-center gap-3 rounded-[inherit] p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-medium">{task.awb}</span>
              <OrderStatusBadge status={task.status} label={STATUS_LABELS[task.status]} />
              <ServiceBadge serviceType={task.serviceType} />
            </div>
            <p className="flex items-start gap-1.5 text-sm">
              <Store className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              <span className="min-w-0 truncate">{task.pickup.businessName}</span>
            </p>
            <p className="flex items-start gap-1.5 text-sm text-muted-foreground">
              <MapPin className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
              <span className="min-w-0 truncate">
                {task.dropoff.customerName} · {addressLine(task.dropoff.address)}
              </span>
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <span>{RIDER_NEXT_STEP[task.status]}</span>
              {promise && task.stage !== "done" && <span className="tabular-nums">Due {promise}</span>}
              {task.codToCollectPaise && (
                <span className="inline-flex items-center gap-0.5 font-medium text-warning">
                  <IndianRupee className="size-3" aria-hidden />
                  Collect {formatPaise(task.codToCollectPaise)}
                </span>
              )}
              {task.attempts > 0 && <span>Attempts: {task.attempts}</span>}
            </div>
          </div>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>
      </CardContent>
    </Card>
  );
}
