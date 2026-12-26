"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { generateLabelHTML } from "@/features/orders/shipping-label";
import { useOrderDetail } from "@/hooks/use-order-detail";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import {
  AssignmentCard, AttemptsCard, DeliveryPromiseCard, OrderMapCard, SlaBadge, TimelineCard, TrackingLinkCard, formatDateTime,
} from "@/components/orders/order-panels";

/** The shipment-tracking view of one order, for its merchant. Same data and panels as the order page. */
export default function TrackingPage() {
  const params = useParams();
  const orderId = params.id as string;
  const { order, insights, loading, notFound, now } = useOrderDetail(orderId);

  function printLabel() {
    if (!order) return;
    const win = window.open("", "_blank");
    if (win) {
      win.document.write(generateLabelHTML(order));
      win.document.close();
    }
  }

  if (loading && !order) {
    return (
      <div className="flex-1 space-y-4 p-4 md:p-6" aria-busy="true" aria-label="Loading tracking">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (notFound || !order || !insights) {
    return (
      <PageContainer title="Order not found">
        <Link href="/merchant/orders" className={buttonVariants({ variant: "outline", size: "sm" })}>Back to orders</Link>
      </PageContainer>
    );
  }

  return (
    <PageContainer
      title={`Tracking ${order.awb}`}
      description={`Order ${order.id} · created ${formatDateTime(order.createdAt)}`}
      actions={
        <Button variant="outline" size="sm" onClick={printLabel}>
          <Printer className="mr-1.5 size-3" aria-hidden /> Print label
        </Button>
      }
    >
      <Link href={`/merchant/orders/${orderId}`} className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" aria-hidden /> Back to order
      </Link>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-2 p-4">
          <OrderStatusBadge status={order.status} label={STATUS_LABELS[order.status]} className="px-3 py-1 text-xs" />
          <ServiceBadge serviceType={order.serviceType} className="text-xs" />
          <SlaBadge state={insights.sla.state} />
        </CardContent>
      </Card>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <OrderMapCard order={order} insights={insights} />
          <TimelineCard insights={insights} />
        </div>
        <div className="space-y-4">
          <DeliveryPromiseCard order={order} insights={insights} />
          <AssignmentCard order={order} insights={insights} now={now} />
          <AttemptsCard insights={insights} />
          <TrackingLinkCard path={insights.trackingPath} />
        </div>
      </div>
    </PageContainer>
  );
}
