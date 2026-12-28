"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bike, Check, Clock3, Copy, CreditCard, ExternalLink, KeyRound, MapPin, Package, Phone, Star, TriangleAlert, User,
} from "lucide-react";
import { type Order, type OrderInsights, type SlaState } from "@/lib/types";
import { formatPaise } from "@/lib/format";
import { formatMinutes, VEHICLE_LABELS } from "@/features/tracking/public-presentation";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/maps";
import { OrderTimeline } from "./order-timeline";
import { cn } from "@/lib/utils";

/**
 * Order detail panels shared by the merchant and admin order pages. They show
 * exactly what the API returned for the signed-in role (`/api/orders/:id` and
 * `/api/orders/:id/insights`); nothing is hidden here for privacy.
 */

export function formatDateTime(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const SLA_STAFF: Record<SlaState, { label: string; variant: "success" | "warning" | "destructive" | "secondary" | "outline" }> = {
  on_time: { label: "Delivered on time", variant: "success" },
  late: { label: "Delivered late", variant: "warning" },
  on_track: { label: "On track", variant: "success" },
  at_risk: { label: "SLA at risk", variant: "warning" },
  breached: { label: "SLA breached", variant: "destructive" },
  not_applicable: { label: "No SLA (closed)", variant: "outline" },
  unknown: { label: "SLA unknown", variant: "outline" },
};

export function SlaBadge({ state }: { state: SlaState }) {
  const s = SLA_STAFF[state];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}

/** Promise, estimate and delivery time, labelled separately. */
export function DeliveryPromiseCard({ order, insights }: { order: Order; insights: OrderInsights }) {
  const { eta, sla } = insights;
  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-surface-warning to-transparent" />
      <CardHeader className="relative flex-row items-center justify-between gap-2 space-y-0">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Clock3 className="size-4 text-warning-ink" aria-hidden /> Delivery promise
        </CardTitle>
        <SlaBadge state={sla.state} />
      </CardHeader>
      <CardContent className="relative space-y-2 text-sm">
        <Row label="Promised by" value={formatDateTime(sla.deadline ?? order.promisedBy)} />
        {eta.kind === "estimate" && eta.arrivalAt && (
          <Row
            label="Estimated arrival (simulated)"
            value={`${formatDateTime(eta.arrivalAt)}${eta.minutesRemaining ? ` · in ${formatMinutes(eta.minutesRemaining)}` : ""}`}
          />
        )}
        {order.deliveredAt && <Row label="Delivered at" value={formatDateTime(order.deliveredAt)} />}
        {order.pickedUpAt && <Row label="Picked up at" value={formatDateTime(order.pickedUpAt)} />}
        {sla.minutesLate !== undefined && sla.minutesLate > 0 && (
          <p className="text-xs text-danger">{formatMinutes(sla.minutesLate)} past the promise.</p>
        )}
        {sla.state === "at_risk" && sla.minutesToDeadline !== undefined && (
          <p className="text-xs text-warning-ink">{formatMinutes(sla.minutesToDeadline)} left before the promise.</p>
        )}
        {eta.kind === "estimate" && (
          <p className="text-[11px] text-muted-foreground">Estimates come from simulated movement, not live traffic.</p>
        )}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-3 gap-y-0.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

/** Rider, offer state, and what happens next. */
export function AssignmentCard({ order, insights, now }: { order: Order; insights: OrderInsights; now: number }) {
  const { rider, offer } = insights;
  const secondsLeft = offer?.state === "pending" ? Math.max(0, Math.ceil((new Date(offer.expiresAt).getTime() - now) / 1000)) : 0;
  let status: string;
  if (order.status === "created") status = "Confirm the order to find a rider.";
  else if (order.status === "confirmed") {
    if (offer?.state === "pending") {
      status = `Offered to ${offer.riderName ?? "a nearby rider"}; waiting for them to accept (${secondsLeft}s left).`;
    } else if (offer) {
      status = `No rider accepted yet (${offer.passedCount} passed or let it expire).`;
    } else status = "No rider has been offered this job yet.";
  } else if (rider) status = order.status === "assigned" ? "Rider accepted and is heading to pickup." : "With the rider.";
  else status = "No rider on this order.";

  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-surface-indigo to-transparent" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Bike className="size-4 text-primary" aria-hidden /> Rider
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-2 text-sm">
        <p className="text-muted-foreground" aria-live="polite">{status}</p>
        {rider && (
          <div className="space-y-1">
            <p className="font-medium">{rider.name}</p>
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="outline" className="text-[10px]">{VEHICLE_LABELS[rider.vehicleType]}</Badge>
              <Badge variant="outline" className="text-[10px]">
                <Star className="mr-0.5 size-2.5" aria-hidden />
                {rider.rating.toFixed(1)}
              </Badge>
              <Badge variant="outline" className="text-[10px]">{rider.status}</Badge>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Phone className="size-3" aria-hidden /> {rider.phone}
            </p>
            {rider.locationUpdatedAt && (
              <p className="text-xs text-muted-foreground">Location updated {formatDateTime(rider.locationUpdatedAt)} (simulated)</p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** The merchant hands this code to the rider at pickup. */
export function PickupCodeCard({ order }: { order: Order }) {
  if (!order.pickupOtp || (order.status !== "confirmed" && order.status !== "assigned")) return null;
  return (
    <Card className="relative overflow-hidden border-gradient-accent shadow-[0_18px_40px_-24px_var(--glow-accent)]">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-br from-surface-lime via-transparent to-surface-indigo" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <KeyRound className="size-4 text-lime-ink" aria-hidden /> Pickup code
        </CardTitle>
      </CardHeader>
      <CardContent className="relative space-y-1">
        <p className="inline-block rounded-lg border border-dashed border-accent/50 bg-background/60 px-3 py-1 font-mono text-2xl font-semibold tracking-[0.3em] tabular-nums">{order.pickupOtp}</p>
        <p className="text-xs text-muted-foreground">Give this to the rider when they collect the package.</p>
      </CardContent>
    </Card>
  );
}

export function AttemptsCard({ insights }: { insights: OrderInsights }) {
  if (insights.attempts.length === 0) return null;
  return (
    <Card className="relative overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-surface-danger to-transparent" />
      <CardHeader className="relative">
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <TriangleAlert className="size-4 text-danger" aria-hidden />
          Delivery attempts ({insights.attempts.length} of {insights.maxAttempts})
        </CardTitle>
      </CardHeader>
      <CardContent className="relative">
        <ol className="space-y-2 text-sm">
          {insights.attempts.map((a) => (
            <li key={a.attempt}>
              <p>
                <span className="font-medium">Attempt {a.attempt}:</span> {a.reason}
              </p>
              {a.note && <p className="break-words text-xs text-muted-foreground">{a.note}</p>}
              <p className="text-[10px] text-muted-foreground">{formatDateTime(a.at)}</p>
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

export function TimelineCard({ insights }: { insights: OrderInsights }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Clock3 className="size-4" aria-hidden /> Timeline
        </CardTitle>
      </CardHeader>
      <CardContent>
        <OrderTimeline entries={insights.timeline} label="Order timeline" />
      </CardContent>
    </Card>
  );
}

/** Pickup, drop-off and (while the order is with them) the rider. */
export function OrderMapCard({ order, insights }: { order: Order; insights: OrderInsights }) {
  const markers: MapMarker[] = [
    { id: "pickup", category: "pickup", position: { lat: order.pickupAddress.lat, lng: order.pickupAddress.lng }, label: "Pickup", detail: order.pickupAddress.line1 },
    { id: "dropoff", category: "dropoff", position: { lat: order.deliveryAddress.lat, lng: order.deliveryAddress.lng }, label: "Drop-off", detail: order.deliveryAddress.line1 },
  ];
  const routes: MapRoute[] = [];
  const loc = insights.rider?.location;
  if (loc) {
    markers.push({ id: "rider", category: "rider", position: loc, label: insights.rider!.name, detail: "Last reported position", state: "busy" });
    const toPickup = order.status === "assigned";
    routes.push({
      id: "rider-next",
      points: [loc, toPickup ? markers[0]!.position : markers[1]!.position],
      label: toPickup ? "Rider to pickup" : "Rider to drop-off",
    });
  } else {
    routes.push({ id: "journey", points: [markers[0]!.position, markers[1]!.position], label: "Pickup to drop-off" });
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <MapPin className="size-4" aria-hidden /> Map
        </CardTitle>
      </CardHeader>
      <CardContent>
        <LiveMap label="Order map" markers={markers} routes={routes} height={260} fitKey={order.id} />
      </CardContent>
    </Card>
  );
}

/** Link to the customer's public tracking page, plus copy. */
export function TrackingLinkCard({ path }: { path?: string }) {
  const [copied, setCopied] = useState(false);
  if (!path) return null;
  async function copy() {
    try {
      await navigator.clipboard.writeText(new URL(path!, window.location.origin).toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <Card>
      <CardContent className="space-y-2 p-4">
        <p className="text-sm font-medium">Customer tracking page</p>
        <p className="text-xs text-muted-foreground">Share this link with the customer. It shows no prices, phone numbers or full address.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={path} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
            <ExternalLink className="mr-1.5 size-3" aria-hidden /> Open tracking page
          </Link>
          <Button variant="outline" size="sm" onClick={() => void copy()} aria-live="polite">
            {copied ? <Check className="mr-1.5 size-3" aria-hidden /> : <Copy className="mr-1.5 size-3" aria-hidden />}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function CustomerCard({ order }: { order: Order }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <User className="size-4" aria-hidden /> Customer
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <p className="font-medium">{order.customer?.name ?? "Not recorded"}</p>
        {order.customer?.phone ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Phone className="size-3" aria-hidden /> {order.customer.phone}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">No phone number on this order.</p>
        )}
        {order.customer?.email && <p className="text-xs text-muted-foreground">{order.customer.email}</p>}
      </CardContent>
    </Card>
  );
}

export function AddressCard({ title, address, tone }: { title: string; address: Order["pickupAddress"]; tone: "pickup" | "dropoff" }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <MapPin className={cn("size-4", tone === "pickup" ? "text-primary" : "text-success")} aria-hidden /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <p>{address.line1}</p>
        {address.line2 && <p>{address.line2}</p>}
        <p>{address.city}, {address.state}</p>
        <p className="font-mono text-xs text-muted-foreground">{address.pinCode}</p>
      </CardContent>
    </Card>
  );
}

export function PackageCard({ order }: { order: Order }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <Package className="size-4" aria-hidden /> Package
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs text-muted-foreground">
                <th className="pb-2 font-medium">Item</th>
                <th className="pb-2 font-medium">SKU</th>
                <th className="pb-2 text-center font-medium">Qty</th>
                <th className="pb-2 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="py-2">{item.name}</td>
                  <td className="py-2 font-mono text-xs text-muted-foreground">{item.sku}</td>
                  <td className="py-2 text-center tabular-nums">{item.quantity}</td>
                  <td className="py-2 text-right tabular-nums">{formatPaise(item.valuePaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Separator className="my-3" />
        <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
          <span>Weight: {order.weightGrams} g</span>
          {order.dimensions && (
            <span>
              Dimensions: {order.dimensions.lengthCm} × {order.dimensions.widthCm} × {order.dimensions.heightCm} cm
            </span>
          )}
          {order.codAmountPaise ? <span>Cash on delivery: {formatPaise(order.codAmountPaise)}</span> : <span>Prepaid</span>}
        </div>
      </CardContent>
    </Card>
  );
}

export function PriceCard({ order }: { order: Order }) {
  const p = order.pricing;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-medium">
          <CreditCard className="size-4" aria-hidden /> Shipping charges
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <PriceLine label="Base" amount={p.basePaise} />
        <PriceLine label="Distance" amount={p.distancePaise} />
        {p.weightSurchargePaise > 0 && <PriceLine label="Weight surcharge" amount={p.weightSurchargePaise} />}
        {p.surgePaise > 0 && <PriceLine label="Surge" amount={p.surgePaise} />}
        {p.codFeePaise > 0 && <PriceLine label="COD fee" amount={p.codFeePaise} />}
        <PriceLine label="GST (18%)" amount={p.taxPaise} />
        <Separator className="my-2" />
        <div className="flex justify-between font-medium">
          <span>Total</span>
          <span className="tabular-nums">{formatPaise(p.totalPaise)}</span>
        </div>
        {order.codAmountPaise ? (
          <p className="text-xs text-muted-foreground">
            The {formatPaise(order.codAmountPaise)} collected from the customer is the goods value, separate from these charges.
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function PriceLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{label}</span>
      <span className="tabular-nums">{formatPaise(amount)}</span>
    </div>
  );
}
