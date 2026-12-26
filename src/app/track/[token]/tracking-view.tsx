"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertTriangle, Bike, Info, MapPin, RefreshCw, SearchX, TimerOff, WifiOff, XCircle } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/motion/skeleton";
import { ServiceBadge } from "@/components/orders/order-badges";
import { OrderTimeline } from "@/components/orders/order-timeline";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/maps";
import { TrackingProgress } from "@/components/tracking/tracking-progress";
import { EtaCard } from "@/components/tracking/eta-card";
import { DeliveryCodeCard } from "@/components/tracking/delivery-code-card";
import { ReportProblemDialog } from "@/components/tracking/report-problem-dialog";
import { useNow, useOffline, useTrackingView, type TrackingError } from "@/hooks/use-tracking-view";
import { type PublicTrackingView } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  STAGE_HEADLINES,
  VEHICLE_LABELS,
  destinationText,
  noticeCopy,
  progressSteps,
  relativeTime,
  stageTone,
  type StageTone,
} from "@/features/tracking/public-presentation";

const TONE_TEXT: Record<StageTone, string> = {
  progress: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-muted-foreground",
};

const NOTICE_STYLE = {
  warning: { box: "border-warning/40 bg-warning/5", icon: AlertTriangle, iconClass: "text-warning" },
  danger: { box: "border-danger/40 bg-danger/5", icon: XCircle, iconClass: "text-danger" },
  info: { box: "border-primary/30 bg-primary/5", icon: Info, iconClass: "text-primary" },
} as const;

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// ── Page states ──────────────────────────────────────────────────────────────

function LoadingState() {
  return (
    <div aria-busy="true" aria-label="Loading shipment" className="space-y-4">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-9 w-64" />
      <Skeleton className="h-28 w-full" rounded="lg" />
      <div className="grid gap-4 lg:grid-cols-5">
        <Skeleton className="h-56 lg:col-span-2" rounded="lg" />
        <Skeleton className="h-56 lg:col-span-3" rounded="lg" />
      </div>
    </div>
  );
}

const ERROR_COPY: Record<TrackingError["kind"], { icon: typeof SearchX; title: string; body: string }> = {
  not_found: {
    icon: SearchX,
    title: "We couldn't find this shipment",
    body: "The tracking link may be incomplete or mistyped. Search with the AWB on your shipping label instead.",
  },
  expired: {
    icon: TimerOff,
    title: "This tracking link has expired",
    body: "Links stop working 30 days after a shipment's journey ends. Contact the seller if you need details about this order.",
  },
  rate_limited: {
    icon: TimerOff,
    title: "Too many attempts",
    body: "Please wait a few minutes before trying again.",
  },
  network: {
    icon: WifiOff,
    title: "We couldn't load this shipment",
    body: "Check your connection and try again.",
  },
};

function ErrorState({ error, onRetry }: { error: TrackingError; onRetry: () => void }) {
  const copy = ERROR_COPY[error.kind];
  const Icon = copy.icon;
  return (
    <div role="alert" className="mx-auto max-w-md py-12 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
        <Icon className="size-6 text-muted-foreground" aria-hidden />
      </span>
      <h1 className="mt-4 font-heading text-2xl font-semibold">{copy.title}</h1>
      <p className="mt-2 text-muted-foreground">{error.kind === "rate_limited" ? error.message : copy.body}</p>
      <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
        <Link href="/track" className={buttonVariants()}>Search for a shipment</Link>
        {(error.kind === "network" || error.kind === "rate_limited") && (
          <Button variant="outline" onClick={onRetry}>
            <RefreshCw className="size-4" aria-hidden /> Try again
          </Button>
        )}
      </div>
    </div>
  );
}

// ── Sections ─────────────────────────────────────────────────────────────────

function Overview({ view, now }: { view: PublicTrackingView; now: Date }) {
  const tone = stageTone(view.stage);
  const updated = relativeTime(view.lastUpdatedAt, now);
  return (
    <header className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {view.recipientFirstName ? `Hi ${view.recipientFirstName}, your order from ` : "Your order from "}
        <span className="font-medium text-foreground">{view.merchantName}</span>
      </p>
      <h1 className={cn("font-heading text-3xl font-bold tracking-tight sm:text-4xl", TONE_TEXT[tone])}>
        {STAGE_HEADLINES[view.stage]}
      </h1>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">AWB</dt>
          <dd className="font-mono font-medium">{view.awb}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Service</dt>
          <dd><ServiceBadge serviceType={view.serviceType} /></dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">Ordered</dt>
          <dd>{formatDate(view.orderedAt)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">
            <MapPin className="size-4" aria-hidden />
            <span className="sr-only">Delivering to</span>
          </dt>
          <dd>{destinationText(view)}</dd>
        </div>
      </dl>
      {updated && <p className="text-xs text-muted-foreground">Last update {updated}</p>}
    </header>
  );
}

function Notices({ view }: { view: PublicTrackingView }) {
  if (view.notices.length === 0) return null;
  return (
    <div className="space-y-2">
      {view.notices.map((notice) => {
        const copy = noticeCopy(notice, view);
        const style = NOTICE_STYLE[copy.tone];
        const Icon = style.icon;
        return (
          <div key={notice} className={cn("flex gap-3 rounded-[10px] border p-3 text-sm", style.box)}>
            <Icon className={cn("mt-0.5 size-4 shrink-0", style.iconClass)} aria-hidden />
            <div>
              <p className="font-medium">{copy.title}</p>
              <p className="text-muted-foreground">{copy.body}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RiderPanel({ view, now }: { view: PublicTrackingView; now: Date }) {
  if (!view.rider) return null;
  const onTheWay = view.stage === "out_for_delivery" || view.stage === "reattempt_out_for_delivery";
  return (
    <section aria-labelledby="rider-heading" className="flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
        <Bike className="size-4" aria-hidden />
      </span>
      <div className="text-sm">
        <h2 id="rider-heading" className="font-medium">
          {view.rider.firstName} · {VEHICLE_LABELS[view.rider.vehicleType]}
        </h2>
        <p className="text-muted-foreground">
          {onTheWay ? "Bringing your package to you." : view.stage === "pickup_scheduled" ? "Heading to the seller to collect your package." : "Has your package."}
        </p>
        {onTheWay && view.map.rider && (
          <p className={cn("mt-1 text-xs", view.map.rider.stale ? "text-warning" : "text-muted-foreground")}>
            Location updated {relativeTime(view.map.rider.updatedAt, now) ?? "recently"}
            {view.map.rider.stale && ", so it may be out of date"}
          </p>
        )}
      </div>
    </section>
  );
}

function mapData(view: PublicTrackingView): { markers: MapMarker[]; routes: MapRoute[] } {
  const markers: MapMarker[] = [];
  if (view.map.pickupArea) {
    markers.push({ id: "pickup", category: "pickup", position: view.map.pickupArea, label: "Pickup area", detail: view.merchantName });
  }
  if (view.map.destinationArea) {
    markers.push({ id: "destination", category: "dropoff", position: view.map.destinationArea, label: "Delivery area", detail: destinationText(view) });
  }
  if (view.map.rider && view.rider) {
    markers.push({
      id: "rider",
      category: "rider",
      position: view.map.rider.position,
      label: view.rider.firstName,
      detail: view.map.rider.stale ? "Location may be out of date" : "Out for delivery",
      state: "busy",
    });
  }
  const routes: MapRoute[] = [];
  if (view.map.rider && view.map.destinationArea) {
    routes.push({ id: "to-you", points: [view.map.rider.position, view.map.destinationArea], label: "Rider to delivery area", progress: view.map.routeProgress });
  } else if (view.map.pickupArea && view.map.destinationArea) {
    routes.push({ id: "journey", points: [view.map.pickupArea, view.map.destinationArea], label: "Pickup to delivery area" });
  }
  return { markers, routes };
}

function MapSection({ view, token }: { view: PublicTrackingView; token: string }) {
  const { markers, routes } = useMemo(() => mapData(view), [view]);
  const onTheWay = view.stage === "out_for_delivery" || view.stage === "reattempt_out_for_delivery";

  let note: string;
  if (onTheWay && view.map.rider) note = "Areas are approximate. The rider's position updates as they move.";
  else if (onTheWay) note = "The rider's live location isn't available right now. Your progress and estimate are still up to date.";
  else if (markers.length > 0) note = "Areas are approximate. You'll see the rider here once your package is out for delivery.";
  else note = "There's nothing to show on the map for this shipment.";

  return (
    <section aria-labelledby="map-heading" className="space-y-3">
      <h2 id="map-heading" className="font-medium">Map</h2>
      {markers.length > 0 && (
        <LiveMap
          label="Shipment map"
          markers={markers}
          routes={routes}
          height={300}
          fitKey={`${token}-${markers.map((m) => m.id).join(",")}`}
        />
      )}
      {typeof view.map.routeProgress === "number" && onTheWay && (
        <p className="text-sm">About {Math.round(view.map.routeProgress * 100)}% of the way to you</p>
      )}
      <p className="text-xs text-muted-foreground">{note}</p>
    </section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function TrackingView() {
  const params = useParams<{ token: string }>();
  const token = typeof params.token === "string" ? params.token : "";
  const { view, loading, error, refresh } = useTrackingView(token);
  const offline = useOffline();
  const now = useNow();

  const steps = useMemo(() => (view ? progressSteps(view) : []), [view]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      {!view && loading && <LoadingState />}
      {!view && !loading && error && <ErrorState error={error} onRetry={refresh} />}

      {view && now && (
        <div className="space-y-6">
          {(offline || error) && (
            <div role="status" className="flex flex-wrap items-center gap-3 rounded-[10px] border border-warning/40 bg-warning/5 p-3 text-sm">
              <WifiOff className="size-4 shrink-0 text-warning" aria-hidden />
              <span className="flex-1">
                {offline ? "You're offline. Showing the last details we received." : "We couldn't refresh just now. Showing the last details we received."}
              </span>
              {!offline && (
                <Button size="sm" variant="outline" onClick={refresh}>
                  Retry
                </Button>
              )}
            </div>
          )}

          <Overview view={view} now={now} />
          <Notices view={view} />

          <Card>
            <CardContent className="py-2">
              <TrackingProgress steps={steps} />
            </CardContent>
          </Card>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-2">
              <CardContent className="space-y-6">
                <EtaCard view={view} now={now} />
                <RiderPanel view={view} now={now} />
                {view.deliveryCodeAvailable && <DeliveryCodeCard token={token} />}
              </CardContent>
            </Card>
            <Card className="lg:col-span-3">
              <CardContent>
                <MapSection view={view} token={token} />
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="space-y-4">
              <h2 className="font-medium">Tracking history</h2>
              <OrderTimeline entries={view.timeline} label="Tracking history" />
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-medium">Need help with this delivery?</h2>
                <p className="text-sm text-muted-foreground">
                  Tell us what&apos;s wrong and we&apos;ll pass it to {view.merchantName} and our operations team.
                </p>
              </div>
              <ReportProblemDialog token={token} merchantName={view.merchantName} />
            </CardContent>
          </Card>

          {view.linkExpiresAt && (
            <p className="text-center text-xs text-muted-foreground">
              This tracking link works until {formatDate(view.linkExpiresAt)}.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
