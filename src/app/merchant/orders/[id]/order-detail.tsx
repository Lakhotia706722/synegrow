"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Copy, Printer, RotateCcw, TriangleAlert, Truck } from "lucide-react";
import { api } from "@/lib/api/client";
import { actionErrorText } from "@/components/orders/action-errors";
import { type OrderAction } from "@/lib/validations/order-action";
import { MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { canTransition } from "@/features/orders/state-machine";
import { generateLabelHTML } from "@/features/orders/shipping-label";
import { useOrderDetail } from "@/hooks/use-order-detail";
import { useToast } from "@/hooks/use-toast";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { ConfirmActionDialog } from "@/components/shared/confirm-action-dialog";
import {
  AddressCard, AssignmentCard, AttemptsCard, CustomerCard, DeliveryPromiseCard, OrderMapCard,
  PackageCard, PickupCodeCard, PriceCard, SlaBadge, TimelineCard, TrackingLinkCard,
} from "@/components/orders/order-panels";
import { cn } from "@/lib/utils";

/** What the rider is doing while the merchant has nothing to press. */
const RIDER_STAGE_NOTE: Partial<Record<string, string>> = {
  assigned: "The rider is on the way to pick up. They'll ask for the pickup code.",
  pickedUp: "Picked up. The rider updates the status from here.",
  inTransit: "In transit. The rider updates the status from here.",
  outForDelivery: "Out for delivery. The customer gives the rider their delivery code.",
};

/** The only lifecycle actions a merchant may take; the API refuses rider steps. */
type MerchantAction = Extract<OrderAction["type"], "confirm" | "request-rider" | "reattempt" | "rto" | "cancel">;

const ACTION_DONE: Record<MerchantAction, string> = {
  confirm: "Order confirmed",
  "request-rider": "Looking for a rider",
  reattempt: "Reattempt dispatched",
  rto: "Return to origin started",
  cancel: "Order cancelled",
};

export default function OrderDetailPage() {
  const params = useParams();
  const { toast } = useToast();
  const orderId = params.id as string;
  const { order, insights, loading, notFound, error, refresh, now } = useOrderDetail(orderId);
  const [busy, setBusy] = useState(false);

  async function run(type: MerchantAction): Promise<boolean> {
    if (!order || busy) return false;
    setBusy(true);
    try {
      await api.orders.act(order.id, { type, expectedVersion: order.version ?? 1 } as OrderAction);
      toast({ title: ACTION_DONE[type], variant: "success" });
      return true;
    } catch (e) {
      toast({ ...actionErrorText(e), variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
      refresh();
    }
  }

  function copyAwb() {
    if (!order) return;
    navigator.clipboard.writeText(order.awb).then(
      () => toast({ title: "AWB copied", variant: "success" }),
      () => toast({ title: "Couldn't copy", variant: "destructive" }),
    );
  }

  function printLabel() {
    if (!order) return;
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(generateLabelHTML(order));
      win.document.close();
    }
  }

  if (loading && !order) return <OrderDetailSkeleton />;
  if (notFound || (!order && !loading)) {
    return (
      <PageContainer title="Order not found">
        <Card>
          <CardContent className="space-y-3 p-6 text-center text-sm text-muted-foreground">
            <p>{error ?? "This order doesn't exist, or it belongs to another business."}</p>
            <Link href="/merchant/orders" className={buttonVariants({ variant: "outline", size: "sm" })}>Back to orders</Link>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }
  if (!order || !insights) return <OrderDetailSkeleton />;

  const attempts = insights.attempts.length;
  const attemptsLeft = MAX_DELIVERY_ATTEMPTS - attempts;
  const offerPending = insights.offer?.state === "pending";

  return (
    <PageContainer
      title={order.awb}
      description={`Order ${order.id}`}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={copyAwb}>
            <Copy className="mr-1.5 size-3" aria-hidden /> Copy AWB
          </Button>
          <Button variant="outline" size="sm" onClick={printLabel}>
            <Printer className="mr-1.5 size-3" aria-hidden /> Print label
          </Button>
        </div>
      }
    >
      <Link href="/merchant/orders" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" aria-hidden /> Back to orders
      </Link>

      <Card>
        <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} label={STATUS_LABELS[order.status]} className="px-3 py-1 text-xs" />
            <ServiceBadge serviceType={order.serviceType} className="text-xs" />
            <SlaBadge state={insights.sla.state} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {RIDER_STAGE_NOTE[order.status] && <p className="text-xs text-muted-foreground">{RIDER_STAGE_NOTE[order.status]}</p>}
            {order.status === "created" && (
              <Button size="sm" disabled={busy} onClick={() => void run("confirm")}>Confirm order</Button>
            )}
            {order.status === "confirmed" && !offerPending && (
              <Button size="sm" disabled={busy} onClick={() => void run("request-rider")}>
                {insights.offer ? "Find another rider" : "Find a rider"}
              </Button>
            )}
            {order.status === "failed" && (
              <>
                <Button size="sm" disabled={busy || attemptsLeft <= 0} onClick={() => void run("reattempt")}>
                  Reattempt delivery
                </Button>
                <ConfirmActionDialog
                  trigger={<><RotateCcw className="mr-1.5 size-3" aria-hidden /> Return to origin</>}
                  triggerVariant="outline"
                  title="Return this package to the pickup address?"
                  description="The rider brings it back to you. This can't be undone."
                  confirmLabel="Start return"
                  variant="destructive"
                  disabled={busy}
                  onConfirm={() => run("rto")}
                />
              </>
            )}
            {canTransition(order.status, "cancelled") && (
              <ConfirmActionDialog
                trigger="Cancel order"
                title="Cancel this order?"
                description="The order stops here and any rider on it is released. This can't be undone."
                confirmLabel="Cancel order"
                variant="destructive"
                disabled={busy}
                onConfirm={() => run("cancel")}
              />
            )}
          </div>
        </CardContent>
      </Card>

      {(order.status === "failed" || order.status === "rto" || order.status === "cancelled") && (
        <Card className="border-danger/30 bg-danger/5">
          <CardContent className="flex items-start gap-3 p-4">
            <TriangleAlert className="mt-0.5 size-5 text-danger" aria-hidden />
            <div className="space-y-1 text-sm">
              <p className="font-medium text-danger">
                {order.status === "failed" ? "Delivery failed" : order.status === "rto" ? "Returned to origin" : "Order cancelled"}
              </p>
              {order.status === "failed" && (
                <p className="text-xs text-muted-foreground">
                  {attemptsLeft > 0
                    ? `${attempts} of ${MAX_DELIVERY_ATTEMPTS} delivery attempts used. Reattempt, or return it to you.`
                    : `All ${MAX_DELIVERY_ATTEMPTS} delivery attempts used. Return it to origin, or ask Synegrow operations to approve another attempt.`}
                </p>
              )}
              {insights.attempts.at(-1) && order.status !== "cancelled" && (
                <p className="text-xs text-muted-foreground">Last reason: {insights.attempts.at(-1)!.reason}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {insights.ops?.escalatedAt && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="p-4 text-sm">
            <p className="font-medium">Escalated by Synegrow operations</p>
            {insights.ops.escalationNote && <p className="mt-1 break-words text-muted-foreground">{insights.ops.escalationNote}</p>}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <OrderMapCard order={order} insights={insights} />
          <TimelineCard insights={insights} />
          <PackageCard order={order} />
          <PriceCard order={order} />
        </div>
        <div className="space-y-4">
          <DeliveryPromiseCard order={order} insights={insights} />
          <AssignmentCard order={order} insights={insights} now={now} />
          <PickupCodeCard order={order} />
          <AttemptsCard insights={insights} />
          <TrackingLinkCard path={insights.trackingPath} />
          <CustomerCard order={order} />
          <AddressCard title="Pickup address" address={order.pickupAddress} tone="pickup" />
          <AddressCard title="Delivery address" address={order.deliveryAddress} tone="dropoff" />
          <Link href={`/merchant/orders/${order.id}/tracking`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "w-full justify-start")}>
            <Truck className="mr-2 size-4" aria-hidden /> Shipment tracking view
          </Link>
        </div>
      </div>
    </PageContainer>
  );
}

function OrderDetailSkeleton() {
  return (
    <div className="flex-1 space-y-4 p-4 md:p-6" aria-busy="true" aria-label="Loading order">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-14 w-full" />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Skeleton className="h-64 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    </div>
  );
}
