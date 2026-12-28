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
  completed: "border-success bg-success text-success-foreground shadow-[0_0_0_3px_var(--surface-success)]",
  current: "border-primary bg-brand-gradient text-primary-foreground ring-4 ring-primary/20 shadow-[0_0_14px_var(--glow-primary)]",
  upcoming: "border-border bg-background text-muted-foreground",
  failed: "border-danger bg-danger text-white shadow-[0_0_0_3px_var(--surface-danger)]",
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
                  upcoming || entries[i + 1]?.state === "upcoming"
                    ? "bg-border"
                    : entries[i + 1]?.state === "current"
                      ? "bg-gradient-to-b from-success/60 to-primary/70"
                      : entries[i + 1]?.state === "failed"
                        ? "bg-gradient-to-b from-success/60 to-danger/60"
                        : "bg-success/50",
                )}
              />
            )}
            <span
              className={cn("relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border-2", DOT[entry.state])}
            >
              {entry.state === "current" && (
                <span aria-hidden="true" className="absolute inset-0 rounded-full bg-primary/40 animate-pulse-ring" />
              )}
              <StateIcon state={entry.state} />
            </span>
            <div
              className={cn(
                "min-w-0 flex-1 pt-0.5",
                entry.state === "current" && "-mt-1 rounded-lg border border-primary/20 bg-surface-indigo px-2.5 py-1.5",
                entry.state === "failed" && "-mt-1 rounded-lg border border-danger/20 bg-surface-danger px-2.5 py-1.5",
              )}
            >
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
