import { cn } from "@/lib/utils";

/** Small coloured dot (uses the text colour); `pulse` adds an expanding ring for in-progress states. */
export function StatusDot({ pulse = false, className }: { pulse?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("relative inline-flex size-1.5 shrink-0", className)}>
      {pulse && <span className="absolute inset-0 rounded-full bg-current animate-pulse-ring" />}
      <span className="relative inline-flex size-1.5 rounded-full bg-current" />
    </span>
  );
}
