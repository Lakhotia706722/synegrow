"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Bike, CircleCheck, CircleX, PackageOpen, Star, Store, Truck } from "lucide-react";
import { api, ApiClientError } from "@/lib/api/client";
import { type Hub, type RiderTaskView } from "@/lib/types";
import {
  filterRiderTasks,
  riderDaySummary,
  sortRiderTasks,
  type RiderTaskFilter,
  type RiderTaskSort,
} from "@/features/riders/day-summary";
import { VEHICLE_LABELS } from "@/features/tracking/public-presentation";
import { useRiderData } from "@/hooks/use-rider-data";
import { useLiveQuery } from "@/hooks/use-live-query";
import { useToast } from "@/hooks/use-toast";
import { PageContainer } from "@/components/layout/page-container";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button, buttonVariants } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/motion/skeleton";
import { OfferCard } from "@/components/rider/offer-card";
import { RiderTaskCard } from "@/components/rider/rider-task-card";
import { RIDER_NEXT_STEP, riderActionErrorText } from "@/components/rider/rider-labels";
import { cn } from "@/lib/utils";

const FILTERS: { value: RiderTaskFilter; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "pickups", label: "Pickups" },
  { value: "deliveries", label: "Deliveries" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
];

const EMPTY_TEXT: Record<RiderTaskFilter, string> = {
  active: "No active jobs. Stay online to get offers.",
  pickups: "No pickups waiting.",
  deliveries: "No drop-offs in progress.",
  completed: "No delivered jobs yet.",
  failed: "No failed, returned or cancelled jobs.",
};

/** Ticks once a second while there's something counting down. */
function useSecondTicker(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [active]);
  return now;
}

export default function RiderDashboard() {
  const { toast } = useToast();
  const { me, tasks } = useRiderData();
  const hubs = useLiveQuery<Hub[]>("hubs", () => api.hubs.list(), []);
  const [filter, setFilter] = useState<RiderTaskFilter>("active");
  const [sort, setSort] = useState<RiderTaskSort>("promise");
  const [busyOffer, setBusyOffer] = useState<string | null>(null);
  const [availabilityBusy, setAvailabilityBusy] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);

  const rider = me.data;
  const hasOffers = (tasks.data ?? []).some((t) => t.stage === "offer");
  const now = useSecondTicker(hasOffers);
  const summary = useMemo(() => riderDaySummary(tasks.data ?? [], new Date(now)), [tasks.data, now]);
  const list = useMemo(() => sortRiderTasks(filterRiderTasks(tasks.data ?? [], filter), sort), [tasks.data, filter, sort]);
  const hub = hubs.data?.find((h) => h.id === rider?.hubId);

  async function setOnline(online: boolean) {
    if (!rider) return;
    setAvailabilityBusy(true);
    setAvailabilityError(null);
    try {
      await api.riders.setAvailability(rider.id, online ? "available" : "offline");
      toast({ title: online ? "You're online" : "You're offline", variant: "success" });
    } catch (e) {
      setAvailabilityError(
        e instanceof ApiClientError && e.code === "RIDER_HAS_ACTIVE_TASKS"
          ? "Finish your active jobs before going offline."
          : e instanceof Error
            ? e.message
            : "Couldn't change availability.",
      );
    } finally {
      setAvailabilityBusy(false);
    }
  }

  async function answer(task: RiderTaskView, accept: boolean) {
    setBusyOffer(task.orderId);
    try {
      await api.rider.act(task.orderId, { type: accept ? "accept-offer" : "decline-offer", expectedVersion: task.version });
      toast({ title: accept ? `Job ${task.awb} is yours` : "Offer declined", variant: accept ? "success" : "default" });
    } catch (e) {
      toast({ title: accept ? "Couldn't accept" : "Couldn't decline", description: riderActionErrorText(e), variant: "destructive" });
      tasks.retry();
    } finally {
      setBusyOffer(null);
    }
  }

  if ((me.loading && !rider) || (tasks.loading && !tasks.data)) return <DashboardSkeleton />;
  if (me.error && !rider) {
    return (
      <PageContainer title="Today">
        <Card>
          <CardContent className="space-y-3 p-6 text-center">
            <p className="text-sm text-muted-foreground">{me.error}</p>
            <Button variant="outline" size="sm" onClick={me.retry}>Try again</Button>
          </CardContent>
        </Card>
      </PageContainer>
    );
  }
  if (!rider) return null;

  const online = rider.status !== "offline";
  const active = summary.activeTrip;

  return (
    <PageContainer
      title="Today"
      description={`Hi ${rider.name.split(" ")[0]}`}
      actions={
        <label className="flex items-center gap-2 text-sm font-medium">
          <span className={cn("size-2 rounded-full", online ? "bg-success" : "bg-muted-foreground")} aria-hidden />
          {online ? (rider.status === "busy" ? "Online · on a job" : "Online") : "Offline"}
          <Switch
            checked={online}
            disabled={availabilityBusy}
            onCheckedChange={(checked) => void setOnline(checked)}
            aria-label="Available for jobs"
          />
        </label>
      }
    >
      {availabilityError && (
        <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          {availabilityError}
        </p>
      )}

      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-2 p-4 text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Bike className="size-4 text-primary" aria-hidden />
            {VEHICLE_LABELS[rider.vehicleType]}
          </span>
          <span className="text-muted-foreground">{hub ? `${hub.name}, ${hub.city}` : rider.hubId}</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Star className="size-3.5 fill-current text-warning" aria-hidden />
            {rider.rating.toFixed(1)}
          </span>
          <span className="text-muted-foreground tabular-nums">
            Success rate {summary.successRate === null ? "—" : `${summary.successRate}%`} · {summary.deliveredTotal} delivered in total
          </span>
        </CardContent>
      </Card>

      {!online && (
        <Card className="border-dashed">
          <CardContent className="p-4 text-sm text-muted-foreground">
            You&apos;re offline, so you won&apos;t get job offers. Switch on availability to start.
          </CardContent>
        </Card>
      )}

      <section aria-labelledby="offers-heading" aria-live="polite" className="space-y-2">
        <h2 id="offers-heading" className={cn("text-sm font-semibold", summary.offers.length === 0 && "sr-only")}>
          Job offers
        </h2>
        {summary.offers.map((task) => (
          <OfferCard
            key={task.orderId}
            task={task}
            now={now}
            busy={busyOffer === task.orderId}
            onAccept={() => void answer(task, true)}
            onDecline={() => void answer(task, false)}
          />
        ))}
      </section>

      {active && (
        <Card className="border-success/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Truck className="size-4 text-success" aria-hidden />
              Current trip · <span className="font-mono">{active.awb}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm">{RIDER_NEXT_STEP[active.status]}</p>
            <Link href={`/rider/tasks/${active.orderId}`} className={cn(buttonVariants({ size: "lg" }), "w-full")}>
              Open job
              <ArrowRight className="ml-1.5 size-4" aria-hidden />
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Store className="size-4 text-primary" />} label="Pickups waiting" value={summary.pendingPickups} />
        <Stat icon={<PackageOpen className="size-4 text-warning" />} label="Drop-offs" value={summary.pendingDrops} />
        <Stat icon={<CircleCheck className="size-4 text-success" />} label="Delivered today" value={summary.deliveredToday} />
        <Stat icon={<CircleX className="size-4 text-danger" />} label="Failed today" value={summary.failedToday} />
      </div>

      <section aria-labelledby="jobs-heading" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="jobs-heading" className="text-sm font-semibold">My jobs</h2>
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as RiderTaskSort)}
            className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
            aria-label="Sort jobs"
          >
            <option value="promise">Due soonest</option>
            <option value="recent">Recently updated</option>
          </select>
        </div>
        <Tabs value={filter} onValueChange={(v) => setFilter(v as RiderTaskFilter)}>
          <TabsList className="w-full overflow-x-auto sm:w-auto">
            {FILTERS.map((f) => (
              <TabsTrigger key={f.value} value={f.value}>
                {f.label}
                <span className="ml-1 tabular-nums text-muted-foreground">
                  {filterRiderTasks(tasks.data ?? [], f.value).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {tasks.error && !tasks.data ? (
          <Card>
            <CardContent className="space-y-2 p-4 text-sm">
              <p>{tasks.error}</p>
              <Button variant="outline" size="sm" onClick={tasks.retry}>Try again</Button>
            </CardContent>
          </Card>
        ) : list.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{EMPTY_TEXT[filter]}</p>
        ) : (
          <ul className="space-y-2" aria-label={`${FILTERS.find((f) => f.value === filter)?.label} jobs`}>
            {list.map((t) => (
              <li key={t.orderId}>
                <RiderTaskCard task={t} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </PageContainer>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <Card>
      <CardContent className="space-y-1 p-4">
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span aria-hidden>{icon}</span>
          {label}
        </p>
        <p className="font-heading text-2xl font-semibold tabular-nums">{value}</p>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="flex-1 space-y-4 p-4 md:p-6" aria-busy="true" aria-label="Loading your jobs">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-14 w-full" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-20 w-full" />
        ))}
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
