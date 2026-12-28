"use client";

import { useRef } from "react";
import { motion, useInView } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";

/**
 * Ring gauge for an existing percentage. `value` null shows an empty ring
 * with "—" (no data). The stroke fills once when it scrolls into view.
 */
export function ProgressRing({
  value,
  label,
  size = 84,
  className,
  ringClassName = "text-primary",
}: {
  value: number | null;
  label: string;
  size?: number;
  className?: string;
  ringClassName?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-24px" });
  const reduced = useReducedMotion();
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const r = 34;
  const c = 2 * Math.PI * r;
  const show = reduced || inView;

  return (
    <div ref={ref} className={cn("flex flex-col items-center gap-2", className)}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox="0 0 80 80" className="size-full -rotate-90" aria-hidden="true">
          <circle cx="40" cy="40" r={r} fill="none" strokeWidth="7" className="stroke-muted" />
          <motion.circle
            cx="40"
            cy="40"
            r={r}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            stroke="currentColor"
            className={ringClassName}
            strokeDasharray={c}
            initial={{ strokeDashoffset: reduced ? c * (1 - pct / 100) : c }}
            animate={{ strokeDashoffset: show ? c * (1 - pct / 100) : c }}
            transition={{ duration: reduced ? 0 : 1.1, ease: [0.25, 0.1, 0.25, 1] }}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center font-heading text-lg font-semibold tabular-nums">
          {value === null ? "—" : `${Math.round(pct)}%`}
        </span>
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}
