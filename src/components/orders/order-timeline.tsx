import { Check, Circle, X } from "lucide-react";
import { type TimelineEntry, type TimelineEntryState } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Renders timeline entries produced by `buildTimeline` (features/tracking).
 * It shows exactly what it is given: what an audience may see is decided
 * there, never here.
 */

const STATE_LABEL: Record<TimelineEntryState, string> = {
  completed: "Completed",
  current: "Current step",
  upcoming: "Upcoming",
  failed: "Did not complete",
};

const DOT: Record<TimelineEntryState, string> = {
  completed: "border-success bg-success text-white",
  current: "border-primary bg-primary text-primary-foreground ring-4 ring-primary/20",
  upcoming: "border-border bg-background text-muted-foreground",
  failed: "border-danger bg-danger text-white",
};

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function StateIcon({ state }: { state: TimelineEntryState }) {
  if (state === "completed") return <Check className="size-3" aria-hidden="true" />;
  if (state === "failed") return <X className="size-3" aria-hidden="true" />;
  return <Circle className={cn("size-2", state === "current" ? "fill-current" : "")} aria-hidden="true" />;
}

export interface OrderTimelineProps {
  entries: TimelineEntry[];
  /** Accessible name for the list, e.g. "Shipment progress". */
  label?: string;
  className?: string;
}

export function OrderTimeline({ entries, label = "Shipment timeline", className }: OrderTimelineProps) {
  if (entries.length === 0) {
    return <p className={cn("text-sm text-muted-foreground", className)}>No tracking updates yet.</p>;
  }

  return (
    <ol className={cn("relative space-y-0", className)} aria-label={label}>
      {entries.map((entry, i) => {
        const isLast = i === entries.length - 1;
        const upcoming = entry.state === "upcoming";
        return (
          <li
            key={entry.id}
            className="relative flex gap-3 pb-5 last:pb-0"
            aria-current={entry.state === "current" ? "step" : undefined}
          >
            {!isLast && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-[11px] top-6 h-[calc(100%-1.5rem)] w-0.5",
                  upcoming || entries[i + 1]?.state === "upcoming" ? "bg-border" : "bg-success/40",
                )}
              />
            )}
            <span
              className={cn("relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2", DOT[entry.state])}
            >
              <StateIcon state={entry.state} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <p className={cn("text-sm font-medium leading-tight", upcoming && "text-muted-foreground font-normal")}>
                {entry.title}
                <span className="sr-only">, {STATE_LABEL[entry.state]}</span>
              </p>
              {entry.reason && (
                <p className="mt-0.5 text-xs text-danger">Reason: {entry.reason}</p>
              )}
              {entry.description && (
                <p className="mt-0.5 break-words text-xs text-muted-foreground">{entry.description}</p>
              )}
              {!upcoming && (
                <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                  {entry.at ? <time dateTime={entry.at}>{formatTime(entry.at)}</time> : "Time not recorded"}
                </p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
