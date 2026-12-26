"use client";

import { useEffect, useMemo, useState } from "react";
import { type MapMarker, type MapRoute, type Order, type OrderStatus, type TimelineAudience, type TrackingEvent } from "@/lib/types";
import { buildTimeline, estimateArrival, evaluateSla } from "@/features/tracking";
import { LiveMap, splitRoute } from "@/components/maps";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { OrderStatusBadge } from "@/components/orders/order-badges";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/**
 * Phase 7.1 showcase: the shared timeline, map, ETA and SLA engines driven by
 * one SAMPLE shipment on a simulated clock. Nothing here is real data and
 * nothing is saved.
 */

const PICKUP = { lat: 19.1197, lng: 72.8468 };
const DROP = { lat: 19.1364, lng: 72.8296 };
const APPROACH = { lat: 19.1105, lng: 72.8601 };

interface Step {
  status: OrderStatus;
  minute: number;
  /** Rider position as a share of pickup → drop-off; -1 = approaching pickup. */
  progress: number;
  description: string;
}

const STEPS: Step[] = [
  { status: "confirmed", minute: 1, progress: -2, description: "Order confirmed by merchant" },
  { status: "assigned", minute: 3, progress: -1, description: "Assigned to sample rider" },
  { status: "pickedUp", minute: 12, progress: 0, description: "Picked up with pickup code" },
  { status: "inTransit", minute: 20, progress: 0.35, description: "On the way to the customer" },
  { status: "outForDelivery", minute: 35, progress: 0.8, description: "Out for delivery" },
  { status: "delivered", minute: 52, progress: 1, description: "Delivered with delivery code" },
];

const SLA_LABELS = {
  on_time: "Delivered on time",
  late: "Delivered late",
  on_track: "On track",
  at_risk: "At risk",
  breached: "Deadline passed",
  not_applicable: "No delivery to judge",
  unknown: "Not enough data",
} as const;

function sampleOrder(start: number, status: OrderStatus, deliveredAt?: string): Order {
  const iso = (m: number) => new Date(start + m * 60_000).toISOString();
  const address = { city: "Mumbai", state: "Maharashtra" };
  return {
    id: "ORD-SAMPLE",
    awb: "SAMPLE",
    merchantId: "SAMPLE",
    serviceType: "instant",
    status,
    pickupAddress: { line1: "Sample pickup", pinCode: "400069", ...address, ...PICKUP },
    deliveryAddress: { line1: "Sample drop-off", pinCode: "400058", ...address, ...DROP },
    items: [],
    weightGrams: 500,
    pricing: { basePaise: 0, distancePaise: 0, weightSurchargePaise: 0, codFeePaise: 0, surgePaise: 0, taxPaise: 0, totalPaise: 0 },
    riderId: status === "created" || status === "confirmed" ? undefined : "RIDER-SAMPLE",
    timeline: [],
    createdAt: iso(0),
    updatedAt: iso(0),
    promisedBy: iso(60),
    deliveredAt,
  };
}

export function TrackingShowcase() {
  // The simulated clock starts in the browser; nothing time-based is prerendered.
  const [start, setStart] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [audience, setAudience] = useState<TimelineAudience>("public");

  useEffect(() => {
    setStart(Date.now());
  }, []);

  const step = STEPS[stepIndex]!;
  const route: MapRoute = useMemo(
    () => ({ id: "sample-route", points: [PICKUP, DROP], progress: Math.max(0, step.progress), label: "Sample route, pickup to drop-off" }),
    [step.progress],
  );

  const riderPosition = step.progress === -1 ? APPROACH : step.progress < -1 ? undefined : splitRoute(route.points, step.progress).at;
  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = [
      { id: "pickup", category: "pickup", position: PICKUP, label: "Pickup (sample)", detail: "Andheri East" },
      { id: "dropoff", category: "dropoff", position: DROP, label: "Drop-off (sample)", detail: "Andheri West" },
    ];
    if (riderPosition) {
      list.push({ id: "rider", category: "rider", position: riderPosition, label: "Sample rider", state: step.status === "delivered" ? "available" : "busy" });
    }
    return list;
  }, [riderPosition, step.status]);

  if (start === null) {
    return <p className="text-sm text-muted-foreground">Preparing sample shipment…</p>;
  }

  const status: OrderStatus = failed ? "failed" : step.status;
  const now = new Date(start + (failed ? 50 : step.minute) * 60_000);
  const deliveredAt = status === "delivered" ? now.toISOString() : undefined;
  const order = sampleOrder(start, status, deliveredAt);

  const events: TrackingEvent[] = [
    { id: "s-0", orderId: order.id, status: "created", timestamp: order.createdAt, description: "Order placed" },
    ...STEPS.slice(0, stepIndex + 1).map((s, i) => ({
      id: `s-${i + 1}`,
      orderId: order.id,
      status: s.status,
      timestamp: new Date(start + s.minute * 60_000).toISOString(),
      description: s.description,
    })),
    ...(failed
      ? [{ id: "s-failed", orderId: order.id, status: "failed" as const, timestamp: now.toISOString(), description: "Customer not reachable at the door", reason: "customer_unavailable" as const }]
      : []),
  ];

  const eta = estimateArrival({ order, riderLocation: riderPosition, vehicleType: "bike", now });
  const sla = evaluateSla(order, now, { etaAt: eta.kind === "estimate" ? eta.arrivalAt : undefined });
  const entries = buildTimeline(order, events, { audience });

  const etaText =
    eta.kind === "estimate"
      ? `About ${eta.minutesRemaining} min${eta.remainingKm !== undefined ? ` · ${eta.remainingKm} km to go` : ""}`
      : eta.kind === "completed"
        ? "Delivered"
        : eta.reason === "awaiting_reattempt"
          ? "Paused until a reattempt is scheduled"
          : "Not available";

  const canAdvance = !failed && stepIndex < STEPS.length - 1;
  const canFail = !failed && step.status === "outForDelivery";

  return (
    <div className="space-y-4">
      <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
        Sample shipment for demonstration only: not a real order, rider or address. Times run on a simulated clock and the
        ETA is a simulation, not a real-world prediction.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <OrderStatusBadge status={status} />
        <span className="text-sm text-muted-foreground">Minute {failed ? 50 : step.minute} of a 60-minute promise</span>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setStepIndex((i) => i + 1)} disabled={!canAdvance}>
            Advance shipment
          </Button>
          {canFail && (
            <Button size="sm" variant="outline" onClick={() => setFailed(true)}>
              Simulate failed attempt
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={() => { setStepIndex(0); setFailed(false); }}>
            Restart
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <LiveMap label="Sample delivery route" markers={markers} routes={[route]} height={300} fitKey="sample" />
          <div className="grid gap-3 sm:grid-cols-2">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Estimated arrival (simulated)</p>
                <p className="mt-1 text-sm font-medium tabular-nums">{etaText}</p>
                {eta.confidence && <p className="mt-0.5 text-xs text-muted-foreground">Confidence: {eta.confidence}</p>}
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs text-muted-foreground">Delivery promise</p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant={sla.state === "at_risk" || sla.state === "breached" || sla.state === "late" ? "destructive" : "outline"}>
                    {SLA_LABELS[sla.state]}
                  </Badge>
                  {sla.minutesToDeadline !== undefined && (
                    <span className="text-xs text-muted-foreground tabular-nums">{sla.minutesToDeadline} min left</span>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="text-sm font-medium">Timeline</CardTitle>
            <div className="flex gap-1" role="group" aria-label="Timeline audience">
              {(["public", "merchant"] as const).map((a) => (
                <Button key={a} size="xs" variant={audience === a ? "default" : "ghost"} aria-pressed={audience === a} onClick={() => setAudience(a)}>
                  {a === "public" ? "Customer view" : "Merchant view"}
                </Button>
              ))}
            </div>
          </CardHeader>
          <CardContent>
            <OrderTimeline entries={entries} label="Sample shipment timeline" />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
