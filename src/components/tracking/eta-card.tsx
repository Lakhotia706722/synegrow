import { Clock3, PackageCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type PublicTrackingView } from "@/lib/types";
import { SLA_LABELS, etaDisplay, formatMinutes } from "@/features/tracking/public-presentation";

const BADGE_VARIANT = { success: "success", warning: "warning", danger: "destructive", progress: "secondary", neutral: "outline" } as const;

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

function dateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/**
 * The arrival estimate. A countdown only while one makes sense; the promised
 * time is always labelled separately from the estimate.
 */
export function EtaCard({ view, now }: { view: PublicTrackingView; now: Date }) {
  const eta = etaDisplay(view, now);
  const sla = SLA_LABELS[view.sla.state];

  return (
    <section aria-labelledby="eta-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="eta-heading" className="text-sm font-medium text-muted-foreground">
          {eta.kind === "delivered" ? "Delivered" : "Estimated arrival"}
        </h2>
        {sla && <Badge variant={BADGE_VARIANT[sla.tone]}>{sla.label}</Badge>}
      </div>

      {eta.kind === "countdown" && (
        <div aria-live="polite">
          <p className="font-heading text-3xl font-semibold tabular-nums">
            {clock(eta.arrivalAt)}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <Clock3 className="size-4" aria-hidden />
            In about {formatMinutes(eta.minutesLeft)}
            {eta.confidence === "low" && " · rough estimate until a rider is assigned"}
          </p>
        </div>
      )}
      {eta.kind === "arriving" && (
        <p aria-live="polite" className="font-heading text-2xl font-semibold">
          Arriving any minute
        </p>
      )}
      {eta.kind === "delivered" && (
        <p className="flex items-center gap-2 font-heading text-2xl font-semibold">
          <PackageCheck className="size-6 text-success" aria-hidden />
          {eta.at ? dateTime(eta.at) : "Delivered"}
        </p>
      )}
      {eta.kind === "none" && (
        <p className="text-sm text-muted-foreground">
          {eta.reason === "ended"
            ? "This shipment is no longer on its way, so there is no arrival estimate."
            : "We'll show an estimate once there's enough information about this shipment."}
        </p>
      )}

      {view.promisedBy && eta.kind !== "delivered" && eta.kind !== "none" && (
        <p className="text-xs text-muted-foreground">Promised by {dateTime(view.promisedBy)}</p>
      )}
      {(eta.kind === "countdown" || eta.kind === "arriving") && (
        <p className="text-xs text-muted-foreground">
          An estimate from simulated rider movement, not a guaranteed time.
        </p>
      )}
    </section>
  );
}
