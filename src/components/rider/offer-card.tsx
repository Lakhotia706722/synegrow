"use client";

import { Clock3, MapPin, Store } from "lucide-react";
import { type RiderTaskView, OFFER_TTL_MS } from "@/lib/types";
import { formatPaise } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ServiceBadge } from "@/components/orders/order-badges";
import { addressLine, formatClock } from "./rider-labels";

/**
 * A job offer with its 30-second countdown. Accept and Decline are disabled
 * once the countdown ends; the API refuses an expired offer either way.
 */
export function OfferCard({
  task,
  now,
  busy,
  onAccept,
  onDecline,
}: {
  task: RiderTaskView;
  now: number;
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
}) {
  const end = task.offerExpiresAt ? new Date(task.offerExpiresAt).getTime() : now;
  const secondsLeft = Math.max(0, Math.ceil((end - now) / 1000));
  const expired = secondsLeft === 0;
  const share = Math.min(1, Math.max(0, (end - now) / OFFER_TTL_MS));
  const promise = formatClock(task.promisedBy);

  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm font-semibold">New job offer</span>
            <ServiceBadge serviceType={task.serviceType} />
          </div>
          <span
            className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums"
            role="timer"
            aria-label={expired ? "Offer expired" : `${secondsLeft} seconds left to accept`}
          >
            <Clock3 className="size-4" aria-hidden />
            {expired ? "Expired" : `${secondsLeft}s`}
          </span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden>
          <div className="h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${share})` }} />
        </div>
        <div className="space-y-1 text-sm">
          <p className="flex items-start gap-1.5">
            <Store className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            <span>
              Pickup: {task.pickup.businessName}, {task.pickup.address.city} {task.pickup.address.pinCode}
            </span>
          </p>
          <p className="flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-success" aria-hidden />
            <span>Drop-off: {addressLine(task.dropoff.address)}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {task.itemCount} item{task.itemCount === 1 ? "" : "s"} · {(task.weightGrams / 1000).toFixed(1)} kg
            {promise && ` · due ${promise}`}
            {task.codToCollectPaise && ` · collect ${formatPaise(task.codToCollectPaise)} cash`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" disabled={busy || expired} onClick={onDecline}>
            Decline
          </Button>
          <Button disabled={busy || expired} onClick={onAccept}>
            Accept
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
