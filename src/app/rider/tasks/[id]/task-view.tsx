"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CircleCheck, IndianRupee, MapPin, Package, Phone, Store, TriangleAlert } from "lucide-react";
import { api, ApiClientError } from "@/lib/api/client";
import { type FailureReason, type RiderTaskView, FAILURE_REASON_LABELS, MAX_DELIVERY_ATTEMPTS } from "@/lib/types";
import { type OrderAction } from "@/lib/validations/order-action";
import { formatPaise } from "@/lib/format";
import { useLiveQuery } from "@/hooks/use-live-query";
import { useRiderData } from "@/hooks/use-rider-data";
import { useToast } from "@/hooks/use-toast";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/motion/skeleton";
import { LiveMap, type MapMarker, type MapRoute } from "@/components/maps";
import { OrderStatusBadge, ServiceBadge } from "@/components/orders/order-badges";
import { STATUS_LABELS } from "@/components/analytics/labels";
import { OfferCard } from "@/components/rider/offer-card";
import { OtpStep } from "@/components/rider/otp-step";
import { FailDeliveryDialog } from "@/components/rider/fail-delivery-dialog";
import { RIDER_NEXT_STEP, addressLine, formatClock, riderActionErrorText } from "@/components/rider/rider-labels";
import { cn } from "@/lib/utils";

const STEPS = [
  { status: "assigned", label: "Pickup" },
  { status: "pickedUp", label: "Collected" },
  { status: "inTransit", label: "In transit" },
  { status: "outForDelivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
] as const;

function StepBar({ status }: { status: RiderTaskView["status"] }) {
  const index = STEPS.findIndex((s) => s.status === status);
  return (
    <ol className="grid grid-cols-5 gap-1" aria-label="Job progress">
      {STEPS.map((s, i) => {
        const done = index > i || status === "delivered";
        const current = index === i && status !== "delivered";
        return (
          <li key={s.status} className="space-y-1" aria-current={current ? "step" : undefined}>
            <span
              aria-hidden
              className={cn("block h-1.5 rounded-full", done ? "bg-success" : current ? "bg-primary" : "bg-muted")}
            />
            <span className={cn("block text-[10px] leading-tight sm:text-xs", current ? "font-medium" : "text-muted-foreground")}>
              {s.label}
              <span className="sr-only">{done ? ", done" : current ? ", current step" : ", to do"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export default function RiderTaskPage() {
  const params = useParams();
  const orderId = params.id as string;
  const { toast } = useToast();
  const { me } = useRiderData();
  const task = useLiveQuery<RiderTaskView>(`rider-task-${orderId}`, () => api.rider.task(orderId), ["order-updated", "demo-reset"]);
  const [busy, setBusy] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());

  const t = task.data;
  const isOffer = t?.stage === "offer";
  useEffect(() => {
    if (!isOffer) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isOffer]);

  const rider = me.data;
  const { markers, routes } = useMemo(() => {
    const markers: MapMarker[] = [];
    const routes: MapRoute[] = [];
    if (!t) return { markers, routes };
    const pickup = { lat: t.pickup.address.lat, lng: t.pickup.address.lng };
    markers.push({ id: "pickup", category: "pickup", position: pickup, label: "Pickup", detail: t.pickup.businessName });
    const a = t.dropoff.address;
    const drop = "lat" in a ? { lat: a.lat, lng: a.lng } : null;
    if (drop) markers.push({ id: "dropoff", category: "dropoff", position: drop, label: "Drop-off", detail: t.dropoff.customerName });
    const live = t.stage === "pickup" || t.stage === "dropoff";
    if (rider && live) {
      markers.push({ id: "me", category: "rider", position: rider.currentLocation, label: "You", state: "busy" });
      const target = t.stage === "pickup" ? pickup : drop;
      if (target) routes.push({ id: "next", points: [rider.currentLocation, target], label: t.stage === "pickup" ? "You to pickup" : "You to drop-off" });
    } else if (drop) {
      routes.push({ id: "job", points: [pickup, drop], label: "Pickup to drop-off" });
    }
    return { markers, routes };
  }, [t, rider]);

  async function act(action: OrderAction, done: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setOtpError(null);
    try {
      await api.rider.act(orderId, action);
      toast({ title: done, variant: "success" });
      return true;
    } catch (e) {
      const text = riderActionErrorText(e);
      if (e instanceof ApiClientError && e.code === "INVALID_OTP") setOtpError(text);
      else toast({ title: "Couldn't update the job", description: text, variant: "destructive" });
      return false;
    } finally {
      setBusy(false);
      task.retry();
    }
  }

  if (task.loading && !t) {
    return (
      <div className="flex-1 space-y-4 p-4 md:p-6" aria-busy="true" aria-label="Loading job">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!t) {
    return (
      <PageContainer title="Job not found">
        <Card>
          <CardContent className="space-y-3 p-6 text-center text-sm text-muted-foreground">
            <p>This job isn&apos;t yours, or the offer has ended.</p>
            <Link href="/rider" className={buttonVariants({ variant: "outline", size: "sm" })}>Back to today</Link>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }

  const expectedVersion = t.version;
  const promise = formatClock(t.promisedBy);
  const fullDrop = "line1" in t.dropoff.address ? t.dropoff.address : null;

  return (
    <PageContainer title={t.awb} description={RIDER_NEXT_STEP[t.status]}>
      <Link href="/rider" className="mb-1 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3" aria-hidden />
        Today
      </Link>

      <div className="flex flex-wrap items-center gap-1.5">
        <OrderStatusBadge status={t.status} label={STATUS_LABELS[t.status]} />
        <ServiceBadge serviceType={t.serviceType} />
        {promise && t.stage !== "done" && <span className="text-xs text-muted-foreground tabular-nums">Due {promise}</span>}
      </div>

      {t.stage !== "offer" && t.stage !== "done" && <StepBar status={t.status} />}

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          {markers.length > 0 && (
            <LiveMap label="Job map" markers={markers} routes={routes} height={280} fitKey={`${t.orderId}-${t.stage}`} />
          )}
          {rider?.locationUpdatedAt && (t.stage === "pickup" || t.stage === "dropoff") && (
            <p className="text-xs text-muted-foreground">
              Your position (simulated) updated {formatClock(rider.locationUpdatedAt)}. It is shared only while you&apos;re on this trip.
            </p>
          )}

          <Card>
            <CardContent className="grid gap-4 p-4 sm:grid-cols-2">
              <div className="space-y-1 text-sm">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <Store className="size-3.5 text-primary" aria-hidden /> Pickup
                </p>
                <p className="font-medium">{t.pickup.businessName}</p>
                <p>{t.pickup.address.line1}</p>
                {t.pickup.address.line2 && <p>{t.pickup.address.line2}</p>}
                <p className="text-muted-foreground">{t.pickup.address.city} {t.pickup.address.pinCode}</p>
              </div>
              <div className="space-y-1 text-sm">
                <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <MapPin className="size-3.5 text-success" aria-hidden /> Drop-off
                </p>
                <p className="font-medium">{t.dropoff.customerName}</p>
                {fullDrop ? (
                  <>
                    <p>{fullDrop.line1}</p>
                    {fullDrop.line2 && <p>{fullDrop.line2}</p>}
                    <p className="text-muted-foreground">{fullDrop.city} {fullDrop.pinCode}</p>
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Phone className="size-3" aria-hidden /> {t.dropoff.customerPhoneMasked} (masked)
                    </p>
                  </>
                ) : (
                  <p className="text-muted-foreground">{addressLine(t.dropoff.address)}</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-wrap gap-x-6 gap-y-2 p-4 text-sm">
              <span className="inline-flex items-center gap-1.5">
                <Package className="size-4 text-muted-foreground" aria-hidden />
                {t.itemCount} item{t.itemCount === 1 ? "" : "s"} · {(t.weightGrams / 1000).toFixed(1)} kg
              </span>
              {t.codToCollectPaise ? (
                <span className="inline-flex items-center gap-1 font-medium text-warning">
                  <IndianRupee className="size-4" aria-hidden /> Collect {formatPaise(t.codToCollectPaise)} cash
                </span>
              ) : (
                <span className="text-muted-foreground">Prepaid: nothing to collect</span>
              )}
              <span className="text-muted-foreground">
                Attempts {t.attempts} of {MAX_DELIVERY_ATTEMPTS}
              </span>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card className="lg:sticky lg:top-20">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Next step</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3" aria-live="polite">
              {t.stage === "offer" && (
                <OfferCard
                  task={t}
                  now={now}
                  busy={busy}
                  onAccept={() => void act({ type: "accept-offer", expectedVersion }, `Job ${t.awb} is yours`)}
                  onDecline={() => void act({ type: "decline-offer", expectedVersion }, "Offer declined")}
                />
              )}
              {t.status === "assigned" && (
                <OtpStep
                  label="Pickup code"
                  hint="Ask the merchant for the 4-digit pickup code."
                  submitLabel="Confirm pickup"
                  busy={busy}
                  error={otpError}
                  onSubmit={(otp) => void act({ type: "pickup", expectedVersion, otp }, "Pickup confirmed")}
                />
              )}
              {t.status === "pickedUp" && (
                <Button size="lg" className="w-full" disabled={busy} onClick={() => void act({ type: "start-transit", expectedVersion }, "Trip started")}>
                  Start trip
                </Button>
              )}
              {t.status === "inTransit" && (
                <Button size="lg" className="w-full" disabled={busy} onClick={() => void act({ type: "out-for-delivery", expectedVersion }, "Out for delivery")}>
                  I&apos;m near the customer: out for delivery
                </Button>
              )}
              {t.status === "outForDelivery" && (
                <>
                  <OtpStep
                    label="Delivery code"
                    hint="The customer sees this code after verifying their mobile number on the tracking page."
                    submitLabel="Confirm delivery"
                    busy={busy}
                    error={otpError}
                    onSubmit={(otp) => void act({ type: "deliver", expectedVersion, otp }, "Delivered. Nice work!")}
                  />
                  <FailDeliveryDialog
                    attempt={t.attempts + 1}
                    busy={busy}
                    onSubmit={(reason: FailureReason, note) =>
                      act({ type: "fail", expectedVersion, reason, ...(note ? { note } : {}) }, "Failed attempt recorded")
                    }
                  />
                </>
              )}
              {t.stage === "done" && <DoneSummary task={t} />}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}

function DoneSummary({ task }: { task: RiderTaskView }) {
  if (task.status === "delivered") {
    return (
      <p className="flex items-center gap-2 text-sm">
        <CircleCheck className="size-5 text-success" aria-hidden />
        Delivered{task.deliveredAt ? ` ${formatClock(task.deliveredAt)}` : ""}.
      </p>
    );
  }
  return (
    <div className="space-y-1 text-sm">
      <p className="flex items-center gap-2 font-medium">
        <TriangleAlert className="size-5 text-danger" aria-hidden />
        {STATUS_LABELS[task.status]}
      </p>
      {task.lastAttempt && (
        <p className="text-muted-foreground">
          Last attempt {formatClock(task.lastAttempt.at)}: {FAILURE_REASON_LABELS[task.lastAttempt.reason]}
          {task.lastAttempt.byYou ? " (by you)" : ""}.
        </p>
      )}
      {task.status === "failed" && (
        <p className="text-muted-foreground">The merchant or operations team decides on a reattempt or return.</p>
      )}
    </div>
  );
}
