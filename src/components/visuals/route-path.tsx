"use client";

import { useRef } from "react";
import { motion, useInView } from "motion/react";
import { useReducedMotion } from "@/lib/animations";
import { cn } from "@/lib/utils";
import { useOffscreenPause } from "./use-offscreen-pause";

const PATHS = {
  wave: "M24 120 C 90 120, 110 40, 180 48 S 280 132, 376 40",
  arc: "M24 130 Q 200 -20 376 110",
  city: "M24 116 L 92 116 L 92 64 L 196 64 L 196 104 L 300 104 L 300 44 L 376 44",
} as const;

/**
 * Decorative delivery route: pickup pin → drop pin. The line draws itself when
 * it scrolls into view and a rider dot then travels along it. Reduced motion
 * shows the finished route with no travelling dot.
 */
export function RoutePath({
  variant = "wave",
  className,
  highlight = "both",
  rider = true,
  strokeClassName = "text-primary",
}: {
  variant?: keyof typeof PATHS;
  className?: string;
  /** Which pin to emphasise. */
  highlight?: "start" | "end" | "both" | "none";
  rider?: boolean;
  strokeClassName?: string;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduced = useReducedMotion();
  useOffscreenPause(ref);
  const d = PATHS[variant];
  const [sx, sy] = d.slice(1).split(" ").map(Number) as [number, number];
  const endMatch = d.match(/(\d+) (\d+)$/);
  const ex = Number(endMatch?.[1] ?? 376);
  const ey = Number(endMatch?.[2] ?? 40);
  const drawn = reduced || inView;

  return (
    <svg ref={ref} viewBox="0 0 400 160" fill="none" aria-hidden="true" className={cn("overflow-visible", className)}>
      <path d={d} className="text-border" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" opacity="0.5" />
      <motion.path
        d={d}
        className={strokeClassName}
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: reduced ? 1 : 0 }}
        animate={{ pathLength: drawn ? 1 : 0 }}
        transition={{ duration: reduced ? 0 : 1.4, ease: [0.25, 0.1, 0.25, 1] }}
      />
      <path d={d} className="text-accent animate-route-dash" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 8" strokeLinecap="round" opacity={drawn ? 0.9 : 0} />
      {rider && !reduced && drawn && (
        <g>
          <circle r="9" className="fill-accent/25" />
          <circle r="5" className="fill-accent" />
          <animateMotion dur="5s" repeatCount="indefinite" path={d} begin="1.4s" keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
        </g>
      )}
      <Pin x={sx} y={sy} active={highlight === "start" || highlight === "both"} tone="primary" />
      <Pin x={ex} y={ey} active={highlight === "end" || highlight === "both"} tone="success" />
    </svg>
  );
}

function Pin({ x, y, active, tone }: { x: number; y: number; active: boolean; tone: "primary" | "success" }) {
  const fill = tone === "primary" ? "fill-primary" : "fill-success";
  const ring = tone === "primary" ? "fill-primary/30" : "fill-success/30";
  return (
    <g transform={`translate(${x} ${y})`}>
      {active && <circle r="8" className={cn(ring, "animate-pulse-ring")} style={{ transformBox: "fill-box", transformOrigin: "center" }} />}
      <circle r="8" className={cn(fill, active ? "opacity-100" : "opacity-50")} />
      <circle r="3" className="fill-background" />
    </g>
  );
}
