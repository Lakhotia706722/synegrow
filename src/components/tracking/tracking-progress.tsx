import { Check, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { type ProgressStep, type ProgressStepState } from "@/features/tracking/public-presentation";

const STATE_LABEL: Record<ProgressStepState, string> = {
  completed: "done",
  current: "current step",
  upcoming: "not yet",
  failed: "did not complete",
};

const DOT: Record<ProgressStepState, string> = {
  completed: "border-success bg-success text-white",
  current: "border-primary bg-primary text-primary-foreground ring-4 ring-primary/20",
  upcoming: "border-border bg-background text-muted-foreground",
  failed: "border-danger bg-danger text-white",
};

function time(iso: string | undefined): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/**
 * The shipment's headline progress: a horizontal stepper from 640px, a
 * vertical list below it. An ordered list either way, so screen readers hear
 * each step and its state.
 */
export function TrackingProgress({ steps }: { steps: ProgressStep[] }) {
  return (
    <ol aria-label="Delivery progress" className="grid gap-0 sm:flex sm:items-start">
      {steps.map((step, i) => {
        const last = i === steps.length - 1;
        const at = time(step.at);
        return (
          <li
            key={step.key}
            aria-current={step.state === "current" ? "step" : undefined}
            className="relative flex gap-3 pb-5 last:pb-0 sm:flex-1 sm:flex-col sm:items-center sm:gap-2 sm:pb-0 sm:text-center"
          >
            {!last && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-7 left-[13px] h-[calc(100%-1.75rem)] w-0.5 sm:top-[13px] sm:left-[calc(50%+14px)] sm:h-0.5 sm:w-[calc(100%-28px)]",
                  step.state === "completed" ? "bg-success" : "bg-border",
                )}
              />
            )}
            <span
              aria-hidden
              className={cn("relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold", DOT[step.state])}
            >
              {step.state === "completed" ? <Check className="size-3.5" /> : step.state === "failed" ? <X className="size-3.5" /> : i + 1}
            </span>
            <span className="min-w-0 pt-0.5 sm:px-1 sm:pt-0">
              <span className={cn("block text-sm font-medium", step.state === "upcoming" && "text-muted-foreground")}>
                {step.label}
                <span className="sr-only">, {STATE_LABEL[step.state]}</span>
              </span>
              {at && <span className="block text-xs text-muted-foreground tabular-nums">{at}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
