"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { api } from "@/lib/api/client";
import { type ActivityItem } from "@/lib/types";
import { useOrderDetail } from "@/hooks/use-order-detail";
import { useLiveQuery } from "@/hooks/use-live-query";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import {
  AddressCard, AssignmentCard, AttemptsCard, CustomerCard, DeliveryPromiseCard, OrderMapCard,
  PackageCard, PriceCard, SlaBadge, TimelineCard, TrackingLinkCard, formatDateTime,
} from "@/components/orders/order-panels";
import { AdminOrderActions } from "@/components/admin/admin-order-actions";

export default function AdminOrderPage() {
  const params = useParams();
  const orderId = params.id as string;
  const { order, insights, loading, notFound, refresh, now } = useOrderDetail(orderId);
  const audit = useLiveQuery<ActivityItem[]>(
    `admin-order-audit-${orderId}`,
    () => api.admin.activity({ entityId: orderId, source: "audit", limit: 50 }),
    ["audit-created", "demo-reset"],
  );

  if (loading && !order) {
    return (
      <div className="flex-1 space-y-4 p-4 md:p-6" aria-busy="true" aria-label="Loading order">
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (notFound || !order || !insights) {
    return (
      <PageContainer title="Order not found">
        <Link href="/admin/orders" className={buttonVariants({ variant: "outline", size: "sm" })}>Back to orders</Link>
      </PageContainer>
    );
  }

  return (
    <PageContainer title={order.awb} description={`Order ${order.id} · merchant ${order.merchantId}`}>
      <Link href="/admin/orders" className="mb-2 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" aria-hidden /> All orders
      </Link>

      <Card>
        <CardContent className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} label={STATUS_LABELS[order.status]} className="px-3 py-1 text-xs" />
            <ServiceBadge serviceType={order.serviceType} className="text-xs" />
            <SlaBadge state={insights.sla.state} />
            {insights.ops?.acknowledgedAt && <Badge variant="secondary">Acknowledged</Badge>}
            {insights.ops?.escalatedAt && <Badge variant="warning">Escalated</Badge>}
          </div>
          <AdminOrderActions
            target={{
              orderId: order.id,
              awb: order.awb,
              status: order.status,
              version: order.version ?? 1,
              attempts: insights.attempts.length,
              city: order.pickupAddress.city,
              riderId: order.riderId,
              offerPending: insights.offer?.state === "pending",
              acknowledged: !!insights.ops?.acknowledgedAt,
              escalated: !!insights.ops?.escalatedAt,
            }}
            onDone={refresh}
          />
        </CardContent>
      </Card>

      {insights.ops?.escalationNote && (
        <Card className="border-warning/40 bg-warning/5">
          <CardContent className="break-words p-4 text-sm">
            <span className="font-medium">Escalation note:</span> {insights.ops.escalationNote}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <OrderMapCard order={order} insights={insights} />
          <TimelineCard insights={insights} />
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium">Audit trail</CardTitle>
            </CardHeader>
            <CardContent>
              {!audit.data || audit.data.length === 0 ? (
                <p className="text-sm text-muted-foreground">{audit.loading ? "Loading…" : "No recorded actions on this order yet."}</p>
              ) : (
                <ol className="space-y-2 text-sm">
                  {audit.data.map((a) => (
                    <li key={a.id} className="border-b pb-2 last:border-0 last:pb-0">
                      <p className="font-medium">{a.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDateTime(a.at)} · {a.actorRole} {a.actor !== a.actorRole ? a.actor : ""} · {a.summary}
                      </p>
                      {a.reason && <p className="break-words text-xs text-muted-foreground">Reason: {a.reason}</p>}
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
          <PackageCard order={order} />
          <PriceCard order={order} />
        </div>
        <div className="space-y-4">
          <DeliveryPromiseCard order={order} insights={insights} />
          <AssignmentCard order={order} insights={insights} now={now} />
          <AttemptsCard insights={insights} />
          <TrackingLinkCard path={insights.trackingPath} />
          <CustomerCard order={order} />
          <AddressCard title="Pickup address" address={order.pickupAddress} tone="pickup" />
          <AddressCard title="Delivery address" address={order.deliveryAddress} tone="dropoff" />
        </div>
      </div>
    </PageContainer>
  );
}
